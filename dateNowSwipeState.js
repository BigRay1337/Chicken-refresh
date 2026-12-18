// Keeps Date.now disabled after the swipe-triggered refresh completes.
// Loaded before dateNowRefresh.js; original game timing scripts stay unchanged.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  // Preserve the browser's native clock before pageScript.js replaces Date.now.
  if (!window.__chickenNativeDateNow) {
    Object.defineProperty(window, "__chickenNativeDateNow", {
      value: Date.now.bind(Date),
      configurable: false,
      enumerable: false,
      writable: false
    });
  }

  const STATE_KEY = "__chicken_date_now_swipe_latch";
  let touchStartY = null;
  let swipeLatch = false;
  let sawRefreshDisabledConfig = false;

  try {
    swipeLatch = sessionStorage.getItem(STATE_KEY) === "1";
  } catch (error) {
    // Storage may be unavailable; this-page behavior still works.
  }

  function saveLatch(enabled) {
    swipeLatch = enabled;
    try {
      if (enabled) {
        sessionStorage.setItem(STATE_KEY, "1");
      } else {
        sessionStorage.removeItem(STATE_KEY);
      }
    } catch (error) {
      // Ignore restricted-storage errors.
    }
  }

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStartY = null;
      return;
    }
    touchStartY = event.touches[0].clientY;
  }, { capture: true, passive: true });

  // Capture phase runs before dateNowRefresh.js handles the same swipe.
  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || !event.changedTouches.length) {
      touchStartY = null;
      return;
    }

    const distance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;

    if (distance >= SWIPE_UP_THRESHOLD_PX) {
      saveLatch(true);
      sawRefreshDisabledConfig = false;
    }
  }, { capture: true, passive: true });

  // Intercept only the refresh-completion attempt to turn Date.now back on.
  // Once that attempted re-enable is blocked, normal popup toggles work again.
  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config || !swipeLatch) {
      return;
    }

    if (data.config.cbDateNowChecked === false) {
      sawRefreshDisabledConfig = true;
      return;
    }

    if (data.config.cbDateNowChecked === true && sawRefreshDisabledConfig) {
      data.config.cbDateNowChecked = false;
      saveLatch(false);
      sawRefreshDisabledConfig = false;
    }
  }, true);
})();
