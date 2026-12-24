// A stationary zero-pixel tap refreshes only the embedded game frame.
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

  // Capture touchend as well so game handlers cannot prevent this tap
  // from being detected. No movement gesture or cancellation is added.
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

    // Let both queued config messages run before navigating this iframe.
    window.setTimeout(function () {
      window.location.reload();
    }, 0);
  }, { capture: true, passive: true });

  window.addEventListener("touchcancel", function () {
    touchStart = null;
  }, { capture: true, passive: true });
})();
