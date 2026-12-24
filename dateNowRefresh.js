// Refresh only the game iframe after one upward swipe of at least 30 px.
(function () {
  "use strict";

  if (window === window.top) return;

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStart = null;
  let latestConfig = null;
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
        maxUp: 0
      };
    } else {
      touchStart = null;
    }
  }, { capture: true, passive: true });

  // Track the upward distance throughout this same gesture.
  window.addEventListener("touchmove", function (event) {
    if (!touchStart || refreshing) return;

    const touch = Array.from(event.touches || []).find(function (item) {
      return item.identifier === touchStart.id;
    });
    if (!touch) return;

    const dy = touchStart.y - touch.clientY;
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

    const maxUp = Math.max(touchStart.maxUp, touchStart.y - touch.clientY);
    touchStart = null;

    // One 30 px upward swipe triggers the 0 px refresh immediately; no second gesture.
    if (maxUp < SWIPE_UP_THRESHOLD_PX) return;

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
})();
