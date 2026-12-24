// Refresh only the game iframe. A 30 px upward swipe arms one
// separate stationary (0 px) touch, which reloads this iframe only.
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

    // Each gesture must begin with exactly one finger.
    if (event.touches && event.touches.length === 1) {
      const touch = event.touches[0];
      touchStart = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        maxUp: 0,
        moved: false
      };
    } else {
      touchStart = null;
      waitingForZeroSwipe = false;
    }
  }, { capture: true, passive: true });

  // Track the full movement path, since touchend coordinates can be unreliable.
  window.addEventListener("touchmove", function (event) {
    if (!touchStart || refreshing) return;

    const touch = Array.from(event.touches || []).find(function (item) {
      return item.identifier === touchStart.id;
    });
    if (!touch) return;

    const dx = touch.clientX - touchStart.x;
    const dy = touchStart.y - touch.clientY;
    if (dx !== 0 || dy !== 0) touchStart.moved = true;
    touchStart.maxUp = Math.max(touchStart.maxUp, dy);
  }, { capture: true, passive: true });

  window.addEventListener("touchend", function (event) {
    if (refreshing || !touchStart || !event.changedTouches) {
      touchStart = null;
      return;
    }

    const touch = Array.from(event.changedTouches).find(function (item) {
      return item.identifier === touchStart.id;
    });
    if (!touch) return;

    const gesture = touchStart;
    const finalX = touch.clientX - gesture.x;
    const finalY = touch.clientY - gesture.y;
    const moved = gesture.moved || finalX !== 0 || finalY !== 0;
    const maxUp = Math.max(gesture.maxUp, -finalY);
    touchStart = null;

    // Gesture one: a 30 px upward swipe only arms the next separate touch.
    if (!waitingForZeroSwipe) {
      if (maxUp >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
      }
      return;
    }

    // Gesture two: only a truly stationary 0 px touch can refresh the game.
    if (moved) {
      // Any moving second gesture cancels the sequence; a new 30 px swipe is required.
      waitingForZeroSwipe = false;
      return;
    }

    // Disarm before reload so each new game load requires the sequence again.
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

    // Reload this iframe like a browser refresh, without reloading the parent page.
    window.location.reload();
  }, { capture: true, passive: true });

  window.addEventListener("touchcancel", function () {
    touchStart = null;
    waitingForZeroSwipe = false;
  }, { capture: true, passive: true });
})();
