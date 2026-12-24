// A 30 px upward swipe is the gesture trigger. After the swipe, perform a
// zero-offset tap at the original touch point, disable Date.now, and refresh the game frame.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
  let refreshTriggered = false;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;
    }
  });

  // Ask the isolated content script for the current settings at startup.
  window.postMessage({ command: "getSpeedConfig" }, "*");

  window.addEventListener("touchstart", function (event) {
    if (event.touches && event.touches.length === 1) {
      touchStart = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
      };
    } else {
      touchStart = null;
    }
  }, { capture: true, passive: true });

  window.addEventListener("touchend", function (event) {
    if (!touchStart || !event.changedTouches || !event.changedTouches.length) {
      touchStart = null;
      return;
    }

    const touch = event.changedTouches[0];
    const startPoint = touchStart;
    const swipeUpDistance = startPoint.y - touch.clientY;
    touchStart = null;

    if (swipeUpDistance < SWIPE_UP_THRESHOLD_PX || refreshTriggered) return;
    refreshTriggered = true;

    // Disable Date.now, then tap at the original touch point (0 px offset).
    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // The swipe only detects the gesture; the synthetic tap itself has 0 px
    // movement and is dispatched at the original touch-start coordinates.
    const tapTarget = document.elementFromPoint(startPoint.x, startPoint.y);
    if (tapTarget) {
      tapTarget.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: startPoint.x,
        clientY: startPoint.y
      }));
    }

    // No timeout: reload this frame immediately. With all_frames enabled,
    // the script runs in the game iframe as well as the top-level document.
    window.location.reload();
  }, { capture: false, passive: true });
})();