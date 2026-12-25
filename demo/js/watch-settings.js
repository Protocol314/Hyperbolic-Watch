(function (global) {
  const PRESETS = [
    { key: "6,4", p: 6, q: 4, label: "{6, 4}" },
    { key: "5,4", p: 5, q: 4, label: "{5, 4}" },
    { key: "7,3", p: 7, q: 3, label: "{7, 3}" },
    { key: "4,5", p: 4, q: 5, label: "{4, 5}" },
    { key: "8,3", p: 8, q: 3, label: "{8, 3}" }
  ];

  const STORAGE_PREFIX = "hyperbolic_watch_cfg_";

  function defaultConfig() {
    return {
      presetKey: "6,4",
      maxDepth: 3,
      clockScale: 0.94,
      maxOffset: 0.82,
      sweepSeconds: true,
      enableLOD: true,
      highlightMirror: true,
      showGenerators: false
    };
  }

  function getPreset(key) {
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].key === key) return PRESETS[i];
    }
    return PRESETS[0];
  }

  function sanitizeConfig(raw) {
    const base = defaultConfig();
    if (!raw || typeof raw !== "object") return base;
    return {
      presetKey: getPreset(raw.presetKey).key,
      maxDepth: Math.min(4, Math.max(1, Math.round(Number(raw.maxDepth) || base.maxDepth))),
      clockScale: Math.min(0.98, Math.max(0.70, Math.round((Number(raw.clockScale) || base.clockScale) * 100) / 100)),
      maxOffset: Math.min(0.92, Math.max(0.40, Math.round((Number(raw.maxOffset) || base.maxOffset) * 100) / 100)),
      sweepSeconds: typeof raw.sweepSeconds === "boolean" ? raw.sweepSeconds : base.sweepSeconds,
      enableLOD: typeof raw.enableLOD === "boolean" ? raw.enableLOD : base.enableLOD,
      highlightMirror: typeof raw.highlightMirror === "boolean" ? raw.highlightMirror : base.highlightMirror,
      showGenerators: typeof raw.showGenerators === "boolean" ? raw.showGenerators : base.showGenerators
    };
  }

  function loadConfig(platform) {
    try {
      const saved = window.localStorage.getItem(STORAGE_PREFIX + platform);
      return saved ? sanitizeConfig(JSON.parse(saved)) : defaultConfig();
    } catch (_) {
      return defaultConfig();
    }
  }

  function saveConfig(platform, config) {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + platform, JSON.stringify(config));
    } catch (_) {}
  }

  function stepPreset(currentKey, delta) {
    let idx = 0;
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].key === currentKey) {
        idx = i;
        break;
      }
    }
    const nextIdx = (idx + delta + PRESETS.length) % PRESETS.length;
    return PRESETS[nextIdx].key;
  }

  function stepNumber(val, delta, min, max) {
    const next = Math.round((val + delta) * 100) / 100;
    return Math.min(max, Math.max(min, next));
  }

  function renderAppleSettings(container, config) {
    const preset = getPreset(config.presetKey);
    container.innerHTML =
      '<div class="apple-section-label">타일링 기하</div>' +
      appleStepperRow("프리셋", preset.label, "preset") +
      appleStepperRow("탐색 깊이", "깊이 " + config.maxDepth, "maxDepth") +
      appleStepperRow("시계 반지름", Math.round(config.clockScale * 100) + "%", "clockScale") +
      '<div class="apple-section-label">렌더링 및 카메라</div>' +
      appleStepperRow("이동 반경", config.maxOffset.toFixed(2), "maxOffset") +
      appleToggleRow("부드러운 초침", config.sweepSeconds, "sweepSeconds") +
      appleToggleRow("동적 LOD", config.enableLOD, "enableLOD") +
      appleToggleRow("미러 색상 강조", config.highlightMirror, "highlightMirror") +
      appleToggleRow("생성원 가이드", config.showGenerators, "showGenerators") +
      '<div class="apple-section-label">동작</div>' +
      '<button type="button" class="apple-action-btn" data-setting-action="resetCamera">카메라 원점 복귀</button>' +
      '<button type="button" class="apple-action-btn apple-action-destructive" data-setting-action="resetDefaults">기본값 복원</button>';
  }

  function appleStepperRow(label, valueText, field) {
    return (
      '<div class="apple-row">' +
        '<div class="apple-row-text">' +
          '<span class="apple-row-label">' + label + '</span>' +
          '<span class="apple-row-value">' + valueText + '</span>' +
        '</div>' +
        '<div class="apple-stepper">' +
          '<button type="button" class="apple-step-btn" data-setting-step="' + field + ':-1" aria-label="' + label + ' 감소">−</button>' +
          '<button type="button" class="apple-step-btn" data-setting-step="' + field + ':1" aria-label="' + label + ' 증가">+</button>' +
        '</div>' +
      '</div>'
    );
  }

  function appleToggleRow(label, checked, field) {
    return (
      '<button type="button" class="apple-row apple-toggle-btn" data-setting-toggle="' + field + '" aria-pressed="' + checked + '">' +
        '<span class="apple-row-label">' + label + '</span>' +
        '<span class="watch-mini-switch" data-checked="' + checked + '"></span>' +
      '</button>'
    );
  }

  function renderGalaxySettings(container, config) {
    const preset = getPreset(config.presetKey);
    container.innerHTML =
      '<h3 class="galaxy-sheet-title">시계 설정</h3>' +
      galaxyStepperRow("타일링", preset.label, "preset") +
      galaxyStepperRow("탐색 깊이", String(config.maxDepth), "maxDepth") +
      galaxyStepperRow("반지름", Math.round(config.clockScale * 100) + "%", "clockScale") +
      galaxyStepperRow("이동 반경", config.maxOffset.toFixed(2), "maxOffset") +
      galaxyToggleRow("부드러운 초침", config.sweepSeconds, "sweepSeconds") +
      galaxyToggleRow("동적 LOD", config.enableLOD, "enableLOD") +
      galaxyToggleRow("미러 색상 강조", config.highlightMirror, "highlightMirror") +
      galaxyToggleRow("생성원 가이드", config.showGenerators, "showGenerators") +
      '<button type="button" class="galaxy-pill-btn galaxy-pill-neutral" data-setting-action="resetCamera">카메라 원점 복귀</button>' +
      '<button type="button" class="galaxy-pill-btn galaxy-pill-destructive" data-setting-action="resetDefaults">기본값 복원</button>' +
      '<button type="button" class="galaxy-pill-btn galaxy-pill-done" data-setting-action="close">완료</button>';
  }

  function galaxyStepperRow(label, valueText, field) {
    return (
      '<div class="galaxy-row">' +
        '<div class="galaxy-row-text">' +
          '<span class="galaxy-row-label">' + label + '</span>' +
          '<span class="galaxy-row-value">' + valueText + '</span>' +
        '</div>' +
        '<div class="galaxy-stepper">' +
          '<button type="button" class="galaxy-step-btn" data-setting-step="' + field + ':-1" aria-label="' + label + ' 감소">−</button>' +
          '<button type="button" class="galaxy-step-btn" data-setting-step="' + field + ':1" aria-label="' + label + ' 증가">+</button>' +
        '</div>' +
      '</div>'
    );
  }

  function galaxyToggleRow(label, checked, field) {
    return (
      '<button type="button" class="galaxy-row galaxy-toggle-btn" data-setting-toggle="' + field + '" aria-pressed="' + checked + '">' +
        '<span class="galaxy-toggle-label">' + label + '</span>' +
        '<span class="galaxy-mini-switch" data-checked="' + checked + '"></span>' +
      '</button>'
    );
  }

  function applyStep(config, field, dir) {
    const next = Object.assign({}, config);
    if (field === "preset") {
      next.presetKey = stepPreset(config.presetKey, dir);
    } else if (field === "maxDepth") {
      next.maxDepth = Math.min(4, Math.max(1, config.maxDepth + dir));
    } else if (field === "clockScale") {
      next.clockScale = stepNumber(config.clockScale, dir * 0.04, 0.70, 0.98);
    } else if (field === "maxOffset") {
      next.maxOffset = stepNumber(config.maxOffset, dir * 0.06, 0.40, 0.92);
    }
    return next;
  }

  function applyToggle(config, field) {
    const next = Object.assign({}, config);
    next[field] = !config[field];
    return next;
  }

  global.HyperbolicWatchSettings = {
    PRESETS,
    defaultConfig,
    getPreset,
    loadConfig,
    saveConfig,
    renderAppleSettings,
    renderGalaxySettings,
    applyStep,
    applyToggle
  };
})(window);
