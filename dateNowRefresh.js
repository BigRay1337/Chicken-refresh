// Refresh the game iframe on a stationary 0 px tap.
(function () {
  "use strict";

  if (window === window.top) return;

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

    if (touch.clientX !== touchStart.x || touch.clientY !== touchStart.y) {
      touchStart.moved = true;
    }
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
    const moved = gesture.moved ||
      touch.clientX !== gesture.x ||
      touch.clientY !== gesture.y;
    touchStart = null;

    // Only a stationary 0 px touch triggers the game refresh.
    if (moved) return;

    refreshing = true;

    const disabledConfig = Object.assign({}, latestConfig || {}, {
      cbDateNowChecked: false
    });
    const enabledConfig = Object.assign({}, disabledConfig, {
      cbDateNowChecked: true
    });

    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: disabledConfig }
    }));
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: enabledConfig }
    }));
    latestConfig = enabledConfig;

    // Reload this game iframe only, not the parent browser page.
    window.location.reload();
  }, { capture: true, passive: true });
})();
