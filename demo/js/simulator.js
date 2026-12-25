(function (global) {
  function getTimeParts(timeState, nowMs) {
    if (timeState.mode === "live") {
      const d = new Date(nowMs);
      const hour = d.getHours() % 12;
      const minute = d.getMinutes();
      const second = d.getSeconds();
      const millis = d.getMilliseconds();
      return {
        hour,
        minute,
        second,
        millis,
        totalSeconds: hour * 3600 + minute * 60 + second + millis / 1000
      };
    }

    const totalSec = ((timeState.simSeconds % 43200) + 43200) % 43200;
    const hour = Math.floor(totalSec / 3600);
    const minute = Math.floor((totalSec % 3600) / 60);
    const second = Math.floor(totalSec % 60);
    const millis = Math.floor((totalSec - Math.floor(totalSec)) * 1000);
    return { hour, minute, second, millis, totalSeconds: totalSec };
  }

  function formatClock12(totalSeconds) {
    const norm = ((totalSeconds % 43200) + 43200) % 43200;
    let h = Math.floor(norm / 3600);
    const m = Math.floor((norm % 3600) / 60);
    const s = Math.floor(norm % 60);
    if (h === 0) h = 12;
    return (
      String(h).padStart(2, "0") +
      ":" +
      String(m).padStart(2, "0") +
      ":" +
      String(s).padStart(2, "0")
    );
  }

  function formatMirrorClock12(totalSeconds) {
    const whole = Math.floor(((totalSeconds % 43200) + 43200) % 43200);
    const mirror = (43200 - whole) % 43200;
    return formatClock12(mirror);
  }

  function getRefreshProfile(platform, mode, sweepSeconds) {
    if (mode === "off") {
      return { intervalMs: Infinity, label: "대기 (0 fps)", badge: "화면 꺼짐" };
    }
    if (mode === "aod") {
      return {
        intervalMs: 60000,
        label: platform === "apple" ? "1분/회 · 감광" : "1분/회 · Ambient",
        badge: platform === "apple" ? "손목 내림 (AOD)" : "손목 내림 (Ambient)"
      };
    }
    if (mode === "lowpower") {
      return {
        intervalMs: 1000,
        label: platform === "apple" ? "1 fps · 깊이 ≤ 2" : "1 fps · 절전 단색",
        badge: platform === "apple" ? "저전력 모드" : "절전 모드"
      };
    }
    if (!sweepSeconds) {
      return { intervalMs: 1000, label: "1 fps (초 단위)", badge: "활성" };
    }
    return { intervalMs: 33, label: "30 fps (부드러운 초침)", badge: "활성" };
  }

  global.HyperbolicSimulator = {
    getTimeParts,
    formatClock12,
    formatMirrorClock12,
    getRefreshProfile
  };
})(window);
