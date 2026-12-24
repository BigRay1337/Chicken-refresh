// Only run inside an iframe so each qualifying sequence reloads the game
// frame itself, not the surrounding browser page or tab.
(function () {
  "use strict";

  if (window === window.top) return;

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
  let waitingForZeroSwipe = false;
  let refreshing = false;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;
    }
  });

  window.postMessage({ command: "getSpeedConfig" }, "*");

  window.addEventListener("touchstart", function (event) {
    if (refreshing) return;

    if (event.touches && event.touches.length === 1) {
      touchStart = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
      };
    } else {
      touchStart = null;
    }
  }, { capture: true, passive: true });

  // Capture touchend early so game handlers cannot swallow the gesture.
  window.addEventListener("touchend", function (event) {
    if (refreshing || !touchStart || !event.changedTouches || !event.changedTouches.length) {
      touchStart = null;
      return;
    }

    const touch = event.changedTouches[0];
    const startPoint = touchStart;
    const movementX = Math.abs(touch.clientX - startPoint.x);
    const movementY = Math.abs(touch.clientY - startPoint.y);
    const swipeUpDistance = startPoint.y - touch.clientY;
    touchStart = null;

    // Gesture one: swipe up at least 30 px. It never refreshes the game.
    if (!waitingForZeroSwipe) {
      if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
      }
      return;
    }

    // Gesture two: only a separate exact 0 px touch can refresh the game.
    if (movementX !== 0 || movementY !== 0) return;

    // Disarm immediately; the next game load starts a fresh gesture cycle.
    waitingForZeroSwipe = false;
    refreshing = true;

    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // Reload this iframe like a browser refresh: the game starts a new session.
    // The top-level page and browser tab are left untouched.
    window.location.reload();
  }, { capture: true, passive: true });
})();
