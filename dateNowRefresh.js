// A 30 px upward swipe is only the trigger. After it ends, disable Date.now
// and send a zero-offset tap to the game; never reload the frame or browser.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;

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

    if (swipeUpDistance < SWIPE_UP_THRESHOLD_PX) return;

    // Disable Date.now, then send the 0 px-offset tap. This runs on every qualifying swipe.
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

  }, { capture: false, passive: true });
})();