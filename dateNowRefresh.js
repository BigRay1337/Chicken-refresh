// A 30 px upward swipe performs a tap in the touched game frame,
// disables Date.now, and immediately reloads that frame (not the browser tab).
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
    const swipeUpDistance = touchStart.y - touch.clientY;
    touchStart = null;

    if (swipeUpDistance < SWIPE_UP_THRESHOLD_PX || refreshTriggered) return;
    refreshTriggered = true;

    // Disable Date.now before triggering the game tap/refresh.
    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // Trigger a tap at the swipe's release point inside this frame.
    const tapTarget = document.elementFromPoint(touch.clientX, touch.clientY);
    if (tapTarget) {
      tapTarget.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: touch.clientX,
        clientY: touch.clientY
      }));
    }

    // No timeout: reload this frame immediately. With all_frames enabled,
    // the script runs in the game iframe as well as the top-level document.
    window.location.reload();
  }, { capture: false, passive: true });
})();