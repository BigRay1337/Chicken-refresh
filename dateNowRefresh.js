// A 30 px upward swipe arms the action only. The next exact 0 px tap
// disables Date.now and sends the game-refresh tap; the swipe never refreshes.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
  let waitingForTap = false;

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

    // First gesture: a 30 px upward swipe only arms the following tap.
    if (!waitingForTap) {
      if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
        waitingForTap = true;
      }
      return;
    }

    // Following gesture: accept only a true 0 px tap (no finger movement).
    if (movementX !== 0 || movementY !== 0) return;
    waitingForTap = false;

    // Disable Date.now only after the separate 0 px tap.
    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    latestConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    // Dispatch the tap at the same coordinates: no swipe-based refresh/reload.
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