// Keep the game frozen on initial load. The first upward swipe permanently
// releases the freeze for this tab session, including after the refresh reload.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  const STATE_KEY = "__chicken_game_unfrozen_after_swipe";
  let touchStartY = null;
  let unfrozen = false;

  try {
    unfrozen = sessionStorage.getItem(STATE_KEY) === "1";
  } catch (error) {
    // Storage may be unavailable in restricted browsing contexts.
  }

  function applyFreezeState(config) {
    if (!unfrozen || !config) return config;
    // Unchecked timing sources run at native speed; speed=0 no longer freezes them.
    config.cbSetIntervalChecked = false;
    config.cbSetTimeoutChecked = false;
    config.cbPerformanceNowChecked = false;
    config.cbDateNowChecked = false;
    config.cbRequestAnimationFrameChecked = false;
    return config;
  }

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStartY = null;
      return;
    }
    touchStartY = event.touches[0].clientY;
  }, { capture: true, passive: true });

  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || !event.changedTouches.length) {
      touchStartY = null;
      return;
    }

    const swipeUpDistance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;
    if (swipeUpDistance < SWIPE_UP_THRESHOLD_PX) return;

    unfrozen = true;
    try {
      sessionStorage.setItem(STATE_KEY, "1");
    } catch (error) {
      // The current-page release still works without session storage.
    }
  }, { capture: true, passive: true });

  // Capture before pageScript.js receives the config. This also prevents the
  // refresh-completion code from accidentally turning the freeze back on.
  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      applyFreezeState(data.config);
    }
  }, true);
})();
