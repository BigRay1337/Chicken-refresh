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

    // Require one finger for each gesture; ignore multitouch starts.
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
    }
  }, { capture: true, passive: true });

  // Track movement during the gesture, not just the final touchend position.
  window.addEventListener("touchmove", function (event) {
    if (!touchStart || refreshing) return;

    const touch = Array.from(event.touches || []).find(function (item) {
      return item.identifier === touchStart.id;
    });
    if (!touch) return;

    const dx = touch.clientX - touchStart.x;
    const dy = touchStart.y - touch.clientY;
    if (dx !== 0 || dy !== 0) touchStart.moved = true;
    if (dy > touchStart.maxUp) touchStart.maxUp = dy;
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
    const maxUp = Math.max(gesture.maxUp, -finalY);
    const moved = gesture.moved || finalX !== 0 || finalY !== 0;
    touchStart = null;

    // First gesture: an upward movement of at least 30 px only arms the next touch.
    if (!waitingForZeroSwipe) {
      if (maxUp >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroSwipe = true;
      }
      return;
    }

    // Second gesture: require a separate touch with absolutely no movement.
    if (moved) {
      // A non-zero second gesture cancels the sequence; start over with 30 px up.
      waitingForZeroSwipe = false;
      return;
    }

    // Disarm before reloading; the reloaded game frame starts a new cycle.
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

    // Browser-style reload of this iframe only; never reload the parent tab.
    window.location.reload();
  }, { capture: true, passive: true });

  window.addEventListener("touchcancel", function () {
    touchStart = null;
    waitingForZeroSwipe = false;
  }, { capture: true, passive: true });
})();
