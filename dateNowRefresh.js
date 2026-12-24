// A 30 px upward swipe arms the action. After at least 3 ms,
// a separate exact 0 px swipe triggers Date.now off and the game-refresh click.
// Each successful refresh resets the gesture sequence.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  const MIN_WAIT_AFTER_SWIPE_MS = 3;
  let touchStart = null;
  let latestConfig = null;
  let waitingForZeroSwipe = false;
  let armedAt = 0;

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

    // First gesture: only a 30 px upward swipe arms the next gesture.
    if (!waitingForZeroSwipe) {
      if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
        armedAt = performance.now();
      }
      return;
    }

    // Second gesture: require an exact 0 px movement.
    if (movementX !== 0 || movementY !== 0) return;

    // The zero-pixel gesture must finish at least 3 ms after the first swipe.
    if (performance.now() - armedAt < MIN_WAIT_AFTER_SWIPE_MS) return;

    // Reset first, so another refresh requires the full gesture sequence again.
    waitingForZeroSwipe = false;
    armedAt = 0;

    // Date.now stays enabled until this qualifying zero-pixel gesture.
    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // Send the game-layer click at the zero-pixel gesture location.
    // No browser/tab reload is requested here.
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
