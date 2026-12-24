// A 30 px upward swipe only arms the next gesture.
// The immediately following exact 0 px swipe triggers Date.now off and the game-layer click.
// Each successful refresh resets the sequence; no browser/tab reload is requested.
(function () {
  "use strict";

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

    // First gesture: a 30 px upward swipe only arms the zero-pixel gesture.
    if (!waitingForZeroSwipe) {
      if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
      }
      return;
    }

    // Only the next exact 0 px gesture can trigger the game refresh.
    if (movementX !== 0 || movementY !== 0) return;

    // Reset immediately so every later refresh requires a new 30 px swipe.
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

    // Trigger the game layer only from the 0 px gesture.
    const gameTarget = document.elementFromPoint(startPoint.x, startPoint.y);
    if (gameTarget) {
      gameTarget.dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: startPoint.x,
        clientY: startPoint.y
      }));
    }
  }, { capture: false, passive: true });
})();
