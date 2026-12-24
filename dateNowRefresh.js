// Refresh only the game iframe after a 30 px upward swipe followed by a stationary 0 px tap.
(function () {
  "use strict";

  if (window === window.top) return;

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
  let waitingForZeroTap = false;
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

    // First action: an upward swipe of at least 30 px arms the stationary tap.
    if (!waitingForZeroTap) {
      if (maxUp >= SWIPE_UP_THRESHOLD_PX) {
        waitingForZeroTap = true;
      }
      return;
    }

    // Second action: only a 0 px tap refreshes. Movement does not disarm the sequence.
    if (moved) return;

    waitingForZeroTap = false;
    refreshing = true;

    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    const enabledConfig = Object.assign({}, disabledConfig, {
      cbDateNowChecked: true
    });

    // Apply false then true synchronously before refreshing this game iframe.
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: disabledConfig }
    }));
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: enabledConfig }
    }));
    latestConfig = enabledConfig;

    // Refresh only this game iframe; leave the parent page untouched.
    window.location.reload();
  }, { capture: true, passive: true });
})();
