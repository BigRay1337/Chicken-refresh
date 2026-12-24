// Refresh the game frame after an upward swipe and disable Date.now first.
(function () {
  "use strict";

  const SWIPE_UP_THRESHOLD_PX = 30;
  let touchStartY = null;
  let refreshTriggered = false;
  let latestConfig = null;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;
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

    const disabledConfig = Object.assign({
      speed: 0,
      cbSetIntervalChecked: true,
      cbSetTimeoutChecked: false,
      cbPerformanceNowChecked: false,
      cbDateNowChecked: true,
      cbRequestAnimationFrameChecked: true
    }, latestConfig || {}, {
      cbDateNowChecked: false
    });

    // Apply the Date.now setting synchronously before refreshing this frame.
    window.dispatchEvent(new MessageEvent("message", {
      data: { command: "setSpeedConfig", config: disabledConfig }
    }));

    // Because the script runs in all frames, this refreshes the game iframe
    // when the swipe occurs inside it, without reloading the parent tab.
    window.location.reload();
  }, { capture: false, passive: true });
})();
