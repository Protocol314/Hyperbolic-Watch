(function (global) {
  const { Complex, MobiusTransform } = global.HyperbolicMath;
  const { buildTilingSpec } = global.HyperbolicTiling;
  const { renderWatchCanvas } = global.HyperbolicRenderer;
  const {
    getTimeParts,
    formatClock12,
    formatMirrorClock12,
    getRefreshProfile
  } = global.HyperbolicSimulator;
  const Settings = global.HyperbolicWatchSettings;

  const LONG_PRESS_MS = 600;
  const RING_DELAY_MS = 120;
  const DRAG_THRESHOLD_PX = 8;
  const RING_CIRCUMFERENCE = 163.36;

  function buildWatchTiling(cfg) {
    const preset = Settings.getPreset(cfg.presetKey);
    return buildTilingSpec(preset.p, preset.q, cfg.maxDepth, cfg.clockScale);
  }

  const initialAppleCfg = Settings.loadConfig("apple");
  const initialGalaxyCfg = Settings.loadConfig("galaxy");

  const state = {
    syncWatches: true,
    time: {
      mode: "live",
      simSeconds: 10 * 3600 + 10 * 60 + 25,
      speed: 0
    },
    watches: {
      apple: {
        mode: "active",
        config: initialAppleCfg,
        tiling: buildWatchTiling(initialAppleCfg),
        camera: MobiusTransform.IDENTITY,
        settingsOpen: false,
        lastRenderMs: 0,
        lastMinuteKey: -1,
        renderedTiles: 0
      },
      galaxy: {
        mode: "active",
        config: initialAppleCfg ? Object.assign({}, initialAppleCfg) : initialGalaxyCfg,
        tiling: buildWatchTiling(initialAppleCfg || initialGalaxyCfg),
        camera: MobiusTransform.IDENTITY,
        bezelAngleDeg: 0,
        settingsOpen: false,
        lastRenderMs: 0,
        lastMinuteKey: -1,
        renderedTiles: 0
      }
    }
  };

  let lastFrameTs = performance.now();
  let forceRender = true;

  const els = {
    appleCanvas: document.getElementById("apple-canvas"),
    galaxyCanvas: document.getElementById("galaxy-canvas"),
    appleOverlay: document.getElementById("apple-overlay"),
    galaxyOverlay: document.getElementById("galaxy-overlay"),
    appleRing: document.getElementById("apple-longpress-ring"),
    galaxyRing: document.getElementById("galaxy-longpress-ring"),
    appleSettingsLayer: document.getElementById("apple-settings-layer"),
    galaxySettingsLayer: document.getElementById("galaxy-settings-layer"),
    appleSettingsScroll: document.getElementById("apple-settings-scroll"),
    galaxySettingsScroll: document.getElementById("galaxy-settings-scroll"),
    appleSheetDone: document.getElementById("apple-sheet-done"),

    appleBadge: document.getElementById("apple-status-badge"),
    galaxyBadge: document.getElementById("galaxy-status-badge"),
    appleMeta: document.getElementById("apple-meta"),
    galaxyMeta: document.getElementById("galaxy-meta"),
    appleCrown: document.getElementById("apple-crown"),
    appleSideBtn: document.getElementById("apple-side-btn"),
    galaxyBezelRing: document.getElementById("galaxy-bezel-ring"),
    galaxyBezelTicks: document.getElementById("galaxy-bezel-ticks"),
    galaxyBtnTop: document.getElementById("galaxy-btn-top"),
    galaxyBtnBottom: document.getElementById("galaxy-btn-bottom"),

    globalModeBtns: document.querySelectorAll("[data-global-mode]"),
    timePresetBtns: document.querySelectorAll("[data-time-preset]"),
    syncToggle: document.getElementById("toggle-sync"),

    metricTime: document.getElementById("metric-time"),
    metricMirror: document.getElementById("metric-mirror"),
    metricTiling: document.getElementById("metric-tiling"),
    metricTilingSub: document.getElementById("metric-tiling-sub"),
    metricGeometry: document.getElementById("metric-geometry"),
    metricCamera: document.getElementById("metric-camera"),
    metricCameraSub: document.getElementById("metric-camera-sub"),

    btnResetCamera: document.getElementById("btn-reset-camera"),
    btnResetAll: document.getElementById("btn-reset-all")
  };

  function getSettingsLayer(platform) {
    return platform === "apple" ? els.appleSettingsLayer : els.galaxySettingsLayer;
  }

  function getSettingsScroll(platform) {
    return platform === "apple" ? els.appleSettingsScroll : els.galaxySettingsScroll;
  }

  function renderSettingsUI(platform) {
    const scroll = getSettingsScroll(platform);
    const prevTop = scroll.scrollTop;
    if (platform === "apple") {
      Settings.renderAppleSettings(scroll, state.watches.apple.config);
    } else {
      Settings.renderGalaxySettings(scroll, state.watches.galaxy.config);
    }
    scroll.scrollTop = prevTop;
  }

  function setSettingsOpen(platform, open) {
    const w = state.watches[platform];
    if (open && (w.mode === "aod" || w.mode === "off")) return;
    w.settingsOpen = open;
    const layer = getSettingsLayer(platform);
    layer.dataset.open = String(open);
    layer.setAttribute("aria-hidden", String(!open));
    if (open) {
      renderSettingsUI(platform);
      getSettingsScroll(platform).scrollTop = 0;
    }
    syncModeUI();
  }

  function updateWatchConfig(sourcePlatform, nextConfig) {
    const targets = state.syncWatches ? ["apple", "galaxy"] : [sourcePlatform];
    for (let i = 0; i < targets.length; i++) {
      const key = targets[i];
      const w = state.watches[key];
      const prev = w.config;
      const needsRebuild =
        prev.presetKey !== nextConfig.presetKey ||
        prev.maxDepth !== nextConfig.maxDepth ||
        prev.clockScale !== nextConfig.clockScale;

      w.config = Object.assign({}, nextConfig);
      w.camera = w.camera.clamped(w.config.maxOffset);
      if (needsRebuild) {
        w.tiling = buildWatchTiling(w.config);
      }
      Settings.saveConfig(key, w.config);
      if (w.settingsOpen) {
        renderSettingsUI(key);
      }
    }
    syncModeUI();
    forceRender = true;
    updateTelemetry();
  }

  function applyCameraTransform(sourcePlatform, transformFn) {
    const targets = state.syncWatches ? ["apple", "galaxy"] : [sourcePlatform];
    for (let i = 0; i < targets.length; i++) {
      const key = targets[i];
      const w = state.watches[key];
      if (w.mode === "aod" || w.mode === "off" || w.settingsOpen) continue;
      w.camera = transformFn(w.camera).clamped(w.config.maxOffset);
    }
    forceRender = true;
    updateTelemetry();
  }

  function resetCamera(targetPlatform) {
    const targets = targetPlatform && !state.syncWatches ? [targetPlatform] : ["apple", "galaxy"];
    for (let i = 0; i < targets.length; i++) {
      const key = targets[i];
      state.watches[key].camera = MobiusTransform.IDENTITY;
      if (key === "galaxy") {
        state.watches.galaxy.bezelAngleDeg = 0;
        els.galaxyBezelTicks.style.transform = "rotate(0deg)";
      }
    }
    forceRender = true;
    updateTelemetry();
  }

  function rotateByDegrees(platform, deltaDeg) {
    const w = state.watches[platform];
    if (w.mode === "aod" || w.mode === "off") return;

    if (w.settingsOpen) {
      getSettingsScroll(platform).scrollTop += deltaDeg * 2.2;
      if (platform === "galaxy") {
        w.bezelAngleDeg += deltaDeg;
        els.galaxyBezelTicks.style.transform = "rotate(" + w.bezelAngleDeg.toFixed(1) + "deg)";
      }
      return;
    }

    const rad = (deltaDeg * Math.PI) / 180;
    applyCameraTransform(platform, (cam) => MobiusTransform.rotation(rad).composed(cam));

    if (platform === "galaxy" || state.syncWatches) {
      const g = state.watches.galaxy;
      if (g.mode !== "aod" && g.mode !== "off" && !g.settingsOpen) {
        g.bezelAngleDeg += deltaDeg;
        els.galaxyBezelTicks.style.transform = "rotate(" + g.bezelAngleDeg.toFixed(1) + "deg)";
      }
    }
  }

  function setWatchMode(platform, mode) {
    const w = state.watches[platform];
    w.mode = mode;
    w.lastMinuteKey = -1;
    if (mode === "aod" || mode === "off") {
      setSettingsOpen(platform, false);
    }
    syncModeUI();
    forceRender = true;
  }

  function setGlobalMode(mode) {
    setWatchMode("apple", mode);
    setWatchMode("galaxy", mode);
  }

  function syncModeUI() {
    const apple = state.watches.apple;
    const galaxy = state.watches.galaxy;
    const sameMode = apple.mode === galaxy.mode ? apple.mode : null;

    els.globalModeBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.globalMode === sameMode));
    });

    const appleProf = getRefreshProfile("apple", apple.mode, apple.config.sweepSeconds);
    const galaxyProf = getRefreshProfile("galaxy", galaxy.mode, galaxy.config.sweepSeconds);

    els.appleBadge.dataset.state = apple.mode;
    els.appleBadge.textContent = apple.settingsOpen ? "설정 편집 중" : appleProf.badge;
    els.galaxyBadge.dataset.state = galaxy.mode;
    els.galaxyBadge.textContent = galaxy.settingsOpen ? "설정 편집 중" : galaxyProf.badge;

    els.appleCanvas.dataset.locked = String(apple.mode === "aod" || apple.mode === "off");
    els.galaxyCanvas.dataset.locked = String(galaxy.mode === "aod" || galaxy.mode === "off");

    els.appleOverlay.dataset.visible = String(apple.mode === "off");
    els.galaxyOverlay.dataset.visible = String(galaxy.mode === "off");

    document.querySelectorAll("[data-watch-aod]").forEach((btn) => {
      const key = btn.dataset.watchAod;
      const isAod = state.watches[key].mode === "aod";
      btn.textContent = isAod ? "손목 올림" : "손목 내림";
    });

    document.querySelectorAll("[data-watch-settings]").forEach((btn) => {
      const key = btn.dataset.watchSettings;
      const isOpen = state.watches[key].settingsOpen;
      btn.textContent = isOpen ? "설정 닫기" : "설정 열기";
    });
  }

  function updateTelemetry(timeParts) {
    const tp = timeParts || getTimeParts(state.time, Date.now());
    const a = state.watches.apple;
    const g = state.watches.galaxy;
    const aPreset = Settings.getPreset(a.config.presetKey);
    const gPreset = Settings.getPreset(g.config.presetKey);

    els.metricTime.textContent = formatClock12(tp.totalSeconds);
    els.metricMirror.textContent = formatMirrorClock12(tp.totalSeconds);

    if (a.config.presetKey === g.config.presetKey && a.config.maxDepth === g.config.maxDepth) {
      els.metricTiling.textContent = aPreset.label + " · 깊이 " + a.config.maxDepth;
      els.metricTilingSub.textContent = "사전 계산 타일 " + a.tiling.tiles.length + "개";
    } else {
      els.metricTiling.textContent = aPreset.label + " / " + gPreset.label;
      els.metricTilingSub.textContent = "Apple " + a.tiling.tiles.length + " · Galaxy " + g.tiling.tiles.length + "개";
    }

    els.metricGeometry.textContent = "d=" + a.tiling.centerDist.toFixed(2) + " · r=" + a.tiling.circleRadius.toFixed(2);
    els.metricCamera.textContent = "|M(0)| " + a.camera.originOffset().toFixed(2);
    els.metricCameraSub.textContent = "회전 " + a.camera.rotationDegrees().toFixed(0) + "°";

    const appleProf = getRefreshProfile("apple", a.mode, a.config.sweepSeconds);
    const galaxyProf = getRefreshProfile("galaxy", g.mode, g.config.sweepSeconds);

    els.appleMeta.textContent =
      aPreset.label +
      " 깊이 " + a.config.maxDepth +
      " · " + appleProf.label +
      " · 타일 " + a.renderedTiles + "개";

    els.galaxyMeta.textContent =
      gPreset.label +
      " 깊이 " + g.config.maxDepth +
      " · " + galaxyProf.label +
      " · 타일 " + g.renderedTiles + "개";
  }

  function bindCanvasGestures(canvas, ringEl, platform) {
    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let dragging = false;
    let ringDelayId = null;
    let longPressId = null;
    let ringRafId = null;

    const progressCircle = ringEl.querySelector(".longpress-progress");

    function stopLongPress() {
      if (ringDelayId !== null) {
        clearTimeout(ringDelayId);
        ringDelayId = null;
      }
      if (longPressId !== null) {
        clearTimeout(longPressId);
        longPressId = null;
      }
      if (ringRafId !== null) {
        cancelAnimationFrame(ringRafId);
        ringRafId = null;
      }
      ringEl.dataset.active = "false";
      progressCircle.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      canvas.dataset.pressing = "false";
    }

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const w = state.watches[platform];
      if (w.mode === "off") {
        setWatchMode(platform, "active");
        return;
      }
      if (w.mode === "aod" || w.settingsOpen) return;

      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragging = false;
      canvas.setPointerCapture(e.pointerId);

      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const pressStart = performance.now();

      ringDelayId = setTimeout(() => {
        ringEl.style.left = localX + "px";
        ringEl.style.top = localY + "px";
        ringEl.dataset.active = "true";
        canvas.dataset.pressing = "true";

        function animateRing(now) {
          const elapsed = now - pressStart - RING_DELAY_MS;
          const progress = Math.min(1, Math.max(0, elapsed / (LONG_PRESS_MS - RING_DELAY_MS)));
          progressCircle.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
          if (progress < 1 && activePointerId !== null && !dragging) {
            ringRafId = requestAnimationFrame(animateRing);
          }
        }
        ringRafId = requestAnimationFrame(animateRing);
      }, RING_DELAY_MS);

      longPressId = setTimeout(() => {
        stopLongPress();
        if (activePointerId !== null && canvas.hasPointerCapture(activePointerId)) {
          canvas.releasePointerCapture(activePointerId);
        }
        activePointerId = null;
        setSettingsOpen(platform, true);
      }, LONG_PRESS_MS);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (activePointerId !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!dragging && moved > DRAG_THRESHOLD_PX) {
        dragging = true;
        stopLongPress();
      }
      if (!dragging) return;

      const rect = canvas.getBoundingClientRect();
      const diskRadius = (Math.min(rect.width, rect.height) / 2) * 0.94;
      if (diskRadius <= 1) return;

      const dx = (e.clientX - lastX) / diskRadius;
      const dy = (e.clientY - lastY) / diskRadius;
      lastX = e.clientX;
      lastY = e.clientY;

      const delta = new Complex(dx, dy).clampedMagnitude(0.35);
      applyCameraTransform(platform, (cam) => MobiusTransform.translation(delta).composed(cam));
    });

    function finishPointer(e) {
      if (activePointerId !== e.pointerId) return;
      stopLongPress();
      dragging = false;
      activePointerId = null;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    }

    canvas.addEventListener("pointerup", finishPointer);
    canvas.addEventListener("pointercancel", finishPointer);

    canvas.addEventListener("dblclick", () => {
      const w = state.watches[platform];
      if (w.mode === "aod" || w.mode === "off" || w.settingsOpen) return;
      resetCamera(platform);
    });

    canvas.addEventListener(
      "wheel",
      (e) => {
        const w = state.watches[platform];
        if (w.mode === "aod" || w.mode === "off" || w.settingsOpen) return;
        e.preventDefault();
        rotateByDegrees(platform, e.deltaY * 0.08);
      },
      { passive: false }
    );
  }

  function bindInWatchSettingsEvents(platform) {
    const scroll = getSettingsScroll(platform);
    scroll.addEventListener("click", (e) => {
      const stepBtn = e.target.closest("[data-setting-step]");
      if (stepBtn) {
        const [field, dirStr] = stepBtn.dataset.settingStep.split(":");
        const next = Settings.applyStep(state.watches[platform].config, field, Number(dirStr));
        updateWatchConfig(platform, next);
        return;
      }

      const toggleBtn = e.target.closest("[data-setting-toggle]");
      if (toggleBtn) {
        const field = toggleBtn.dataset.settingToggle;
        const next = Settings.applyToggle(state.watches[platform].config, field);
        updateWatchConfig(platform, next);
        return;
      }

      const actionBtn = e.target.closest("[data-setting-action]");
      if (actionBtn) {
        const action = actionBtn.dataset.settingAction;
        if (action === "resetCamera") {
          resetCamera(platform);
          setSettingsOpen(platform, false);
        } else if (action === "resetDefaults") {
          updateWatchConfig(platform, Settings.defaultConfig());
          resetCamera(platform);
        } else if (action === "close") {
          setSettingsOpen(platform, false);
        }
      }
    });
  }

  function bindHardwareControls() {
    let crownDragging = false;
    let crownLastY = 0;

    els.appleCrown.addEventListener("pointerdown", (e) => {
      if (state.watches.apple.mode === "off") {
        setWatchMode("apple", "active");
        return;
      }
      crownDragging = true;
      crownLastY = e.clientY;
      els.appleCrown.setPointerCapture(e.pointerId);
    });

    els.appleCrown.addEventListener("pointermove", (e) => {
      if (!crownDragging) return;
      const dy = e.clientY - crownLastY;
      crownLastY = e.clientY;
      rotateByDegrees("apple", dy * 0.9);
    });

    els.appleCrown.addEventListener("pointerup", (e) => {
      crownDragging = false;
      if (els.appleCrown.hasPointerCapture(e.pointerId)) {
        els.appleCrown.releasePointerCapture(e.pointerId);
      }
    });

    els.appleCrown.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        rotateByDegrees("apple", e.deltaY * 0.12);
      },
      { passive: false }
    );

    els.appleSideBtn.addEventListener("click", () => {
      if (state.watches.apple.settingsOpen) {
        setSettingsOpen("apple", false);
        return;
      }
      const next = state.watches.apple.mode === "aod" ? "active" : "aod";
      setWatchMode("apple", next);
    });

    els.appleSheetDone.addEventListener("click", () => {
      setSettingsOpen("apple", false);
    });

    let bezelDragging = false;
    let lastBezelAngle = 0;

    function pointerAngleOnBezel(e) {
      const rect = els.galaxyBezelRing.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(e.clientY - cy, e.clientX - cx);
    }

    els.galaxyBezelRing.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".galaxy-watch-screen")) return;
      if (state.watches.galaxy.mode === "off") {
        setWatchMode("galaxy", "active");
        return;
      }
      bezelDragging = true;
      lastBezelAngle = pointerAngleOnBezel(e);
      els.galaxyBezelRing.setPointerCapture(e.pointerId);
    });

    els.galaxyBezelRing.addEventListener("pointermove", (e) => {
      if (!bezelDragging) return;
      const current = pointerAngleOnBezel(e);
      let diff = current - lastBezelAngle;
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      lastBezelAngle = current;
      rotateByDegrees("galaxy", (diff * 180) / Math.PI);
    });

    els.galaxyBezelRing.addEventListener("pointerup", (e) => {
      bezelDragging = false;
      if (els.galaxyBezelRing.hasPointerCapture(e.pointerId)) {
        els.galaxyBezelRing.releasePointerCapture(e.pointerId);
      }
    });

    els.galaxyBtnTop.addEventListener("click", () => {
      if (state.watches.galaxy.settingsOpen) {
        setSettingsOpen("galaxy", false);
        return;
      }
      resetCamera("galaxy");
    });

    els.galaxyBtnBottom.addEventListener("click", () => {
      if (state.watches.galaxy.settingsOpen) {
        setSettingsOpen("galaxy", false);
        return;
      }
      const next = state.watches.galaxy.mode === "aod" ? "active" : "aod";
      setWatchMode("galaxy", next);
    });
  }

  function bindGlobalControls() {
    els.globalModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => setGlobalMode(btn.dataset.globalMode));
    });

    els.timePresetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.dataset.timePreset;
        if (preset === "live") {
          state.time.mode = "live";
          state.time.speed = 0;
        } else if (preset === "1010") {
          state.time.mode = "manual";
          state.time.simSeconds = 10 * 3600 + 10 * 60 + 25;
          state.time.speed = 0;
        } else if (preset === "fast") {
          state.time.mode = "manual";
          state.time.speed = 60;
        }
        els.timePresetBtns.forEach((b) => {
          b.setAttribute("aria-pressed", String(b.dataset.timePreset === preset));
        });
        forceRender = true;
      });
    });

    els.syncToggle.addEventListener("change", () => {
      state.syncWatches = els.syncToggle.checked;
      if (state.syncWatches) {
        state.watches.galaxy.camera = state.watches.apple.camera;
        updateWatchConfig("apple", state.watches.apple.config);
      }
    });

    document.querySelectorAll("[data-watch-rotate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [platform, deg] = btn.dataset.watchRotate.split(":");
        rotateByDegrees(platform, Number(deg));
      });
    });

    document.querySelectorAll("[data-watch-reset]").forEach((btn) => {
      btn.addEventListener("click", () => resetCamera(btn.dataset.watchReset));
    });

    document.querySelectorAll("[data-watch-aod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.watchAod;
        setWatchMode(key, state.watches[key].mode === "aod" ? "active" : "aod");
      });
    });

    document.querySelectorAll("[data-watch-settings]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.watchSettings;
        setSettingsOpen(key, !state.watches[key].settingsOpen);
      });
    });

    els.btnResetCamera.addEventListener("click", () => resetCamera());

    els.btnResetAll.addEventListener("click", () => {
      state.syncWatches = true;
      els.syncToggle.checked = true;
      state.time.mode = "live";
      state.time.speed = 0;
      els.timePresetBtns.forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.timePreset === "live"));
      });
      setSettingsOpen("apple", false);
      setSettingsOpen("galaxy", false);
      setGlobalMode("active");
      updateWatchConfig("apple", Settings.defaultConfig());
      resetCamera();
    });

    window.addEventListener("resize", () => {
      forceRender = true;
    });
  }

  function tick(ts) {
    const dtSec = Math.min((ts - lastFrameTs) / 1000, 0.25);
    lastFrameTs = ts;

    if (state.time.mode === "manual" && state.time.speed > 0) {
      state.time.simSeconds = (state.time.simSeconds + dtSec * state.time.speed) % 43200;
    }

    const nowMs = Date.now();
    const timeParts = getTimeParts(state.time, nowMs);
    const minuteKey = timeParts.hour * 60 + timeParts.minute;

    const pairs = [
      { key: "apple", canvas: els.appleCanvas },
      { key: "galaxy", canvas: els.galaxyCanvas }
    ];

    let anyRendered = false;
    for (let i = 0; i < pairs.length; i++) {
      const { key, canvas } = pairs[i];
      const w = state.watches[key];
      const prof = getRefreshProfile(key, w.mode, w.config.sweepSeconds);

      let shouldDraw = forceRender;
      if (!shouldDraw) {
        if (w.mode === "aod") {
          shouldDraw = minuteKey !== w.lastMinuteKey;
        } else if (prof.intervalMs < Infinity) {
          shouldDraw = ts - w.lastRenderMs >= prof.intervalMs;
        }
      }

      if (shouldDraw) {
        const res = renderWatchCanvas(canvas, {
          platform: key,
          mode: w.mode,
          tiling: w.tiling,
          camera: w.camera,
          timeParts,
          config: w.config
        });
        w.renderedTiles = res.renderedTiles;
        w.lastRenderMs = ts;
        w.lastMinuteKey = minuteKey;
        anyRendered = true;
      }
    }

    if (anyRendered || forceRender) {
      updateTelemetry(timeParts);
      forceRender = false;
    }

    requestAnimationFrame(tick);
  }

  bindCanvasGestures(els.appleCanvas, els.appleRing, "apple");
  bindCanvasGestures(els.galaxyCanvas, els.galaxyRing, "galaxy");
  bindInWatchSettingsEvents("apple");
  bindInWatchSettingsEvents("galaxy");
  bindHardwareControls();
  bindGlobalControls();
  syncModeUI();
  updateTelemetry();
  requestAnimationFrame(tick);
})(window);
