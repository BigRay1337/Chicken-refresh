// Refresh the game frame after an upward swipe and disable Date.now first.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  const DATE_NOW_DISABLED_KEY = "__chicken_date_now_disabled_after_swipe";
  let touchStartY = null;
  let refreshTriggered = false;
  let latestConfig = null;
  let disableDateNowAfterReload = false;

  try {
    disableDateNowAfterReload =
      sessionStorage.getItem(DATE_NOW_DISABLED_KEY) === "1";
  } catch (error) {
    // Continue without persistence if session storage is unavailable.
  }

  function applyDateNowDisabled(config) {
    const disabledConfig = Object.assign({
      speed: 0,
      cbSetIntervalChecked: true,
      cbSetTimeoutChecked: false,
      cbPerformanceNowChecked: false,
      cbDateNowChecked: true,
      cbRequestAnimationFrameChecked: true
    }, config || {}, {
      cbDateNowChecked: false
    });

    // A synchronous message event lets pageScript apply the setting before
    // the next operation, unlike asynchronous window.postMessage().
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: disabledConfig }
    }));
    latestConfig = disabledConfig;
  }

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;

      // Restore the disabled state in the newly loaded game frame.
      if (disableDateNowAfterReload) {
        disableDateNowAfterReload = false;
        try {
          sessionStorage.removeItem(DATE_NOW_DISABLED_KEY);
        } catch (error) {
          // The setting still applies for this document.
        }
        applyDateNowDisabled(latestConfig);
      }
    }
  });

  window.addEventListener("touchstart", function (event) {
    if (refreshTriggered || !event.touches || event.touches.length !== 1) {
      touchStartY = null;
      return;
    }
    touchStartY = event.touches[0].clientY;
  }, { capture: true, passive: true });

  window.addEventListener("touchend", function (event) {
    if (
      refreshTriggered ||
      touchStartY === null ||
      !event.changedTouches ||
      !event.changedTouches.length
    ) {
      touchStartY = null;
      return;
    }

    const swipeUpDistance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;
    if (swipeUpDistance < SWIPE_UP_THRESHOLD_PX) return;

    refreshTriggered = true;
    try {
      sessionStorage.setItem(DATE_NOW_DISABLED_KEY, "1");
      disableDateNowAfterReload = true;
    } catch (error) {
      // The pre-refresh setting still applies if storage is unavailable.
    }

    applyDateNowDisabled(latestConfig);

    // This script runs in all frames, so a swipe inside the game iframe
    // refreshes that iframe immediately without reloading the parent tab.
    window.location.reload();
  }, { capture: false, passive: true });
})();
