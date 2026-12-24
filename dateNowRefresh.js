// Only run inside an iframe so the game frame can be refreshed without
// reloading the surrounding browser page. A 30 px upward swipe arms the
// next exact 0 px gesture; that second gesture disables Date.now and reloads
// only this iframe. Reloading resets the gesture sequence for the next cycle.
(function () {
  "use strict";

  // Do not attach this refresh gesture to the top-level browser page.
  if (window === window.top) return;

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
  let waitingForZeroSwipe = false;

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
    const endX = touch.clientX;
    const endY = touch.clientY;
    const swipeUpDistance = startPoint.y - endY;
    const movementX = Math.abs(endX - startPoint.x);
    const movementY = Math.abs(endY - startPoint.y);
    touchStart = null;

    // First gesture: a 30 px upward swipe only arms the next gesture.
    if (!waitingForZeroSwipe) {
      if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
      }
      return;
    }

    // Second gesture: only an exact 0 px movement triggers the frame refresh.
    if (movementX !== 0 || movementY !== 0) return;

    // Reset before refreshing; the reloaded iframe starts disarmed.
    waitingForZeroSwipe = false;

    // Date.now remains unchanged until the qualifying 0 px gesture.
    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // Browser-style refresh of this iframe only, not the parent page/tab.
    window.location.reload();
  }, { capture: false, passive: true });
})();
