// A zero-movement tap refreshes this game iframe only.
// This script runs in all frames; never reload the top-level browser page.
(function () {
  "use strict";

  let touchStart = null;
  let latestConfig = null;
  let refreshInProgress = false;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;
    }
  });

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStart = null;
      return;
    }

    const touch = event.touches[0];
    touchStart = { x: touch.clientX, y: touch.clientY };
  }, { capture: true, passive: true });

  // Bubble phase preserves the game's existing touch handling.
  // No extra swipe, movement cancellation, or preventDefault is added.
  window.addEventListener("touchend", function (event) {
    if (!touchStart || !event.changedTouches || event.changedTouches.length !== 1) {
      touchStart = null;
      return;
    }

    const touch = event.changedTouches[0];
    const isZeroPixelTap =
      touch.clientX === touchStart.x &&
      touch.clientY === touchStart.y;

    touchStart = null;

    if (!isZeroPixelTap || refreshInProgress || window === window.top) {
      return;
    }

    refreshInProgress = true;

    // Toggle Date Now off, then back on immediately.
    if (latestConfig) {
      const disabledConfig = Object.assign({}, latestConfig, {
        cbDateNowChecked: false
      });
      window.postMessage({
        command: "setSpeedConfig",
        config: disabledConfig
      }, "*");

      const enabledConfig = Object.assign({}, disabledConfig, {
        cbDateNowChecked: true
      });
      latestConfig = enabledConfig;
      window.postMessage({
        command: "setSpeedConfig",
        config: enabledConfig
      }, "*");
    }

    // Reload only the current frame, which is the embedded game frame.
    window.location.reload();
  }, { capture: false, passive: true });
})();
