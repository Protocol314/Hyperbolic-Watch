(function (global) {
  const { Complex } = global.HyperbolicMath;

  function toScreen(z, diskCenter, diskRadius) {
    return {
      x: diskCenter.x + z.re * diskRadius,
      y: diskCenter.y + z.im * diskRadius
    };
  }

  function renderWatchCanvas(canvas, options) {
    const {
      platform,
      mode,
      tiling,
      camera,
      timeParts,
      config
    } = options;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return { renderedTiles: 0 };

    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);

    if (mode === "off") {
      ctx.restore();
      return { renderedTiles: 0 };
    }

    const isAOD = mode === "aod";
    const isLowPower = mode === "lowpower";
    const isApple = platform === "apple";

    if (isAOD) {
      ctx.globalAlpha = isApple ? 0.62 : 0.56;
    } else if (isLowPower) {
      ctx.globalAlpha = isApple ? 0.88 : 0.78;
    }

    const diskCenter = { x: width / 2, y: height / 2 };
    const diskRadius = (Math.min(width, height) / 2) * (isApple ? 0.93 : 0.95);

    const smoothSecond = config.sweepSeconds && !isLowPower && !isAOD
      ? timeParts.second + timeParts.millis / 1000
      : timeParts.second;
    const minuteVal = timeParts.minute + (isAOD ? 0 : smoothSecond / 60);
    const hourVal = (timeParts.hour % 12) + minuteVal / 60;

    const hourAngle = (hourVal * Math.PI) / 6 - Math.PI / 2;
    const minuteAngle = (minuteVal * Math.PI) / 30 - Math.PI / 2;
    const secondAngle = (smoothSecond * Math.PI) / 30 - Math.PI / 2;

    const r0 = tiling.baseClockRadius;
    const hourTip = new Complex(Math.cos(hourAngle) * r0 * 0.50, Math.sin(hourAngle) * r0 * 0.50);
    const hourMid = hourTip.scale(0.5);
    const minuteTip = new Complex(Math.cos(minuteAngle) * r0 * 0.76, Math.sin(minuteAngle) * r0 * 0.76);
    const minuteMid = minuteTip.scale(0.5);
    const secondTip = new Complex(Math.cos(secondAngle) * r0 * 0.86, Math.sin(secondAngle) * r0 * 0.86);
    const secondMid = secondTip.scale(0.5);

    ctx.save();
    ctx.beginPath();
    ctx.arc(diskCenter.x, diskCenter.y, diskRadius, 0, Math.PI * 2);
    ctx.clip();

    if (config.showGenerators && !isAOD) {
      ctx.strokeStyle = isLowPower ? "rgba(255, 255, 255, 0.14)" : "rgba(96, 165, 250, 0.30)";
      ctx.lineWidth = 1;
      for (let i = 0; i < tiling.generatorArcs.length; i++) {
        const arc = tiling.generatorArcs[i];
        ctx.beginPath();
        for (let j = 0; j < arc.length; j++) {
          const p = toScreen(camera.apply(arc[j]), diskCenter, diskRadius);
          if (j === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    const effectiveMaxDepth = isLowPower
      ? (isApple ? Math.min(tiling.maxDepth, 2) : Math.min(tiling.maxDepth, 1))
      : tiling.maxDepth;

    let renderedTiles = 0;
    const refRadius = Math.max(tiling.baseClockRadius, 0.05);

    for (let i = 0; i < tiling.tiles.length; i++) {
      const tile = tiling.tiles[i];
      if (tile.depth > effectiveMaxDepth) continue;

      const viewCircle = camera.applyCircle(tile.circleCenter, tile.circleRadius);
      const screenRadius = viewCircle.radius * diskRadius;
      if (config.enableLOD && screenRadius < 2.0) continue;

      renderedTiles++;

      const screenCenter = toScreen(viewCircle.center, diskCenter, diskRadius);
      const screenPivot = toScreen(camera.apply(tile.pivot), diskCenter, diskRadius);
      const weightScale = Math.min(Math.max(viewCircle.radius / refRadius, 0.22), 1.0);
      const emphasizeMirror = config.highlightMirror && tile.inverted;

      let dialFill = null;
      if (!isAOD && !(isLowPower && !isApple)) {
        if (isLowPower) {
          dialFill = emphasizeMirror ? "rgba(38, 28, 18, 0.85)" : "rgba(18, 22, 28, 0.85)";
        } else {
          dialFill = emphasizeMirror ? "#23140A" : "#14181F";
        }
      }

      let primaryColor;
      if (isAOD) {
        primaryColor = isApple ? "rgba(255, 255, 255, 0.82)" : "rgba(218, 220, 224, 0.78)";
      } else if (isLowPower && !isApple) {
        primaryColor = emphasizeMirror ? "#D1D5DB" : "#F3F4F6";
      } else {
        primaryColor = emphasizeMirror ? "#FFB74D" : "#FFFFFF";
      }

      const secondColor = isLowPower
        ? "#9CA3AF"
        : emphasizeMirror
          ? "#4FC3F7"
          : "#FF6B00";

      ctx.beginPath();
      ctx.arc(screenCenter.x, screenCenter.y, screenRadius, 0, Math.PI * 2);
      if (dialFill) {
        ctx.fillStyle = dialFill;
        ctx.fill();
      }
      ctx.strokeStyle = primaryColor;
      ctx.globalAlpha = (isAOD ? 0.32 : 0.52) * (isAOD ? 0.7 : 1);
      ctx.lineWidth = Math.max(1.25 * weightScale, 0.75);
      ctx.stroke();
      ctx.globalAlpha = isAOD ? (isApple ? 0.62 : 0.56) : isLowPower ? (isApple ? 0.88 : 0.78) : 1;

      const showTicks = !config.enableLOD || screenRadius >= 14;
      if (showTicks && !(isLowPower && !isApple && tile.depth > 0)) {
        const majorW = Math.max(1.6 * weightScale, 0.85);
        const minorW = Math.max(0.85 * weightScale, 0.5);
        ctx.lineCap = "round";
        for (let t = 0; t < tile.ticks.length; t++) {
          const tick = tile.ticks[t];
          const p1 = toScreen(camera.apply(tick.start), diskCenter, diskRadius);
          const p2 = toScreen(camera.apply(tick.end), diskCenter, diskRadius);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.strokeStyle = primaryColor;
          ctx.globalAlpha = (tick.isMajor ? 0.85 : 0.42) * (isAOD ? 0.58 : 1);
          ctx.lineWidth = tick.isMajor ? majorW : minorW;
          ctx.stroke();
        }
        ctx.globalAlpha = isAOD ? (isApple ? 0.62 : 0.56) : isLowPower ? (isApple ? 0.88 : 0.78) : 1;
      }

      const useCurved = !isLowPower && (!config.enableLOD || screenRadius >= 12);

      drawGeodesicHand(ctx, tile, camera, screenPivot, hourMid, hourTip, diskCenter, diskRadius, primaryColor, Math.max(2.9 * weightScale, 0.95), useCurved);
      drawGeodesicHand(ctx, tile, camera, screenPivot, minuteMid, minuteTip, diskCenter, diskRadius, primaryColor, Math.max(2.0 * weightScale, 0.8), useCurved);

      const showSecondHand = !isAOD && !(isLowPower && !isApple) && (!config.enableLOD || screenRadius >= 8);
      if (showSecondHand) {
        drawGeodesicHand(ctx, tile, camera, screenPivot, secondMid, secondTip, diskCenter, diskRadius, secondColor, Math.max(1.1 * weightScale, 0.65), useCurved);
      }

      if (!config.enableLOD || screenRadius >= 10) {
        ctx.beginPath();
        ctx.arc(screenPivot.x, screenPivot.y, Math.max(2.2 * weightScale, 1.0), 0, Math.PI * 2);
        ctx.fillStyle = isAOD ? "#9CA3AF" : secondColor;
        ctx.fill();
      }
    }

    ctx.restore();

    ctx.beginPath();
    ctx.arc(diskCenter.x, diskCenter.y, diskRadius, 0, Math.PI * 2);
    ctx.strokeStyle = isAOD
      ? "rgba(156, 163, 175, 0.5)"
      : isLowPower
        ? (isApple ? "#EAB308" : "#9CA3AF")
        : "#FF6B00";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (isLowPower && isApple) {
      ctx.beginPath();
      ctx.arc(width / 2, 16, 5, 0, Math.PI * 2);
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    ctx.restore();
    return { renderedTiles };
  }

  function drawGeodesicHand(ctx, tile, camera, screenPivot, mid, tip, diskCenter, diskRadius, color, lineWidth, curved) {
    const screenTip = toScreen(camera.apply(tile.transform(tip)), diskCenter, diskRadius);
    ctx.beginPath();
    ctx.moveTo(screenPivot.x, screenPivot.y);
    if (curved) {
      const screenMid = toScreen(camera.apply(tile.transform(mid)), diskCenter, diskRadius);
      ctx.lineTo(screenMid.x, screenMid.y);
    }
    ctx.lineTo(screenTip.x, screenTip.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  global.HyperbolicRenderer = {
    renderWatchCanvas
  };
})(window);
