// Arm on a 30px upward swipe; the next stationary finger tap triggers
// Date.now=false and immediately reloads only the game frame.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  const TAP_MOVEMENT_PX = 0;
  const DATE_NOW_DISABLED_KEY = "__chicken_date_now_disabled_after_tap";

  let touchStart = null;
  let awaitingTap = false;
  let refreshTriggered = false;
  let latestConfig = null;
  let disableDateNowAfterReload = false;

  try {
    disableDateNowAfterReload =
      sessionStorage.getItem(DATE_NOW_DISABLED_KEY) === "1";
  } catch (error) {}

  function applyDateNowDisabled(config) {
    const disabledConfig = Object.assign({
      speed: 0,
      cbSetIntervalChecked: true,
      cbSetTimeoutChecked: false,
      cbPerformanceNowChecked: false,
      cbDateNowChecked: true,
      cbRequestAnimationFrameChecked: true
    }, config || {}, { cbDateNowChecked: false });

    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: disabledConfig }
    }));
    latestConfig = disabledConfig;
  }

  function triggerTapAction() {
    if (refreshTriggered) return;
    refreshTriggered = true;

    // Disable Date.now synchronously before reloading the game frame.
    applyDateNowDisabled(latestConfig);
    try {
      sessionStorage.setItem(DATE_NOW_DISABLED_KEY, "1");
      disableDateNowAfterReload = true;
    } catch (error) {}

    window.location.reload();
  }

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;

      if (disableDateNowAfterReload) {
        disableDateNowAfterReload = false;
        try {
          sessionStorage.removeItem(DATE_NOW_DISABLED_KEY);
        } catch (error) {}
        applyDateNowDisabled(latestConfig);
      }
    }
  });

  window.addEventListener("touchstart", function (event) {
    if (refreshTriggered || !event.touches || event.touches.length !== 1) {
      touchStart = null;
      return;
    }

    const touch = event.touches[0];
    touchStart = {
      x: touch.clientX,
      y: touch.clientY,
      wasAwaitingTap: awaitingTap
    };
  }, { capture: true, passive: true });

  window.addEventListener("touchend", function (event) {
    if (
      refreshTriggered ||
      !touchStart ||
      !event.changedTouches ||
      event.changedTouches.length !== 1
    ) {
      touchStart = null;
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = Math.abs(touch.clientX - touchStart.x);
    const deltaY = Math.abs(touch.clientY - touchStart.y);
    const wasAwaitingTap = touchStart.wasAwaitingTap;
    const swipeUpDistance = touchStart.y - touch.clientY;
    touchStart = null;

    // A separate second finger touch must be a stationary 0px tap.
    if (wasAwaitingTap) {
      if (deltaX === TAP_MOVEMENT_PX && deltaY === TAP_MOVEMENT_PX) {
        triggerTapAction();
      }
      return;
    }

    if (swipeUpDistance >= SWIPE_UP_THRESHOLD_PX) {
      awaitingTap = true;
    }
  }, { capture: false, passive: true });
})();
