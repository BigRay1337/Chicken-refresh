// Keep Date.now frozen until a 30px upward swipe followed by a separate
// stationary tap. The tap unlocks Date.now and refreshes this game frame.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  const TAP_MOVEMENT_PX = 0;
  const DATE_NOW_UNLOCKED_KEY = "__chicken_date_now_unlocked_after_gesture";

  let touchStart = null;
  let awaitingTap = false;
  let refreshTriggered = false;
  let latestConfig = null;
  let dateNowUnlocked = false;

  try {
    dateNowUnlocked =
      sessionStorage.getItem(DATE_NOW_UNLOCKED_KEY) === "1";
  } catch (error) {}

  // Shared with pageScript.js so animation callbacks cannot move cars
  // until the required swipe-then-tap gesture has completed.
  window.__chickenGameFrozen = !dateNowUnlocked;

  function setDateNowState(config, enabled) {
    const nextConfig = Object.assign({
      speed: 0,
      cbSetIntervalChecked: true,
      cbSetTimeoutChecked: false,
      cbPerformanceNowChecked: false,
      cbDateNowChecked: false,
      cbRequestAnimationFrameChecked: true
    }, config || {}, { cbDateNowChecked: enabled });

    latestConfig = nextConfig;
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: nextConfig }
    }));
  }

  function triggerTapAction() {
    if (refreshTriggered) return;
    refreshTriggered = true;
    dateNowUnlocked = true;
    window.__chickenGameFrozen = false;

    // Persist the unlocked state so the game remains Date.now-enabled
    // when this iframe reloads. The browser tab is not intentionally reloaded.
    try {
      sessionStorage.setItem(DATE_NOW_UNLOCKED_KEY, "1");
    } catch (error) {}

    setDateNowState(latestConfig, true);
    window.location.reload();
  }

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;

      // Hold Date.now at false before the gesture. After the gesture,
      // allow the configured true state to pass through unchanged.
      if (!dateNowUnlocked) {
        window.__chickenGameFrozen = true;
        if (data.config.cbDateNowChecked !== false) {
          setDateNowState(data.config, false);
        }
      } else {
        window.__chickenGameFrozen = false;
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

    // The next, separate touch must be a stationary 0px tap.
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
