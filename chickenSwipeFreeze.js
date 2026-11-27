(function () {
  "use strict";

  // Keep the clock state private to this closure; do not publish dateNowValue
  // or any helper variables on window.
  const originalDateNow = Date.now.bind(Date);
  const SWIPE_UP_THRESHOLD_PX = 30;

  let frozen = false;
  let touchStartY = null;
  let speed = 1;
  let dateNowValue = originalDateNow();
  let lastRealNow = dateNowValue;

  function advanceClock() {
    const realNow = originalDateNow();
    const elapsed = Math.max(0, realNow - lastRealNow);
    lastRealNow = realNow;

    if (!frozen) {
      dateNowValue += elapsed * speed;
    }

    return Math.floor(dateNowValue);
  }

  Date.now = function () {
    return advanceClock();
  };

  function freezeAfterLoad() {
    advanceClock();
    frozen = true;
  }

  if (document.readyState === "complete") {
    freezeAfterLoad();
  } else {
    window.addEventListener("load", freezeAfterLoad, { once: true });
  }

  // Use the extension's existing speed setting (1 = normal, 2 = 2x,
  // 0.5 = half speed, 0 = stopped). Re-anchor before changing the rate.
  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) return;

    advanceClock();
    const nextSpeed = Number(data.config.speed);
    speed = Number.isFinite(nextSpeed) && nextSpeed >= 0 ? nextSpeed : 1;
  });

  window.addEventListener("touchstart", function (event) {
    touchStartY = event.touches && event.touches.length === 1
      ? event.touches[0].clientY
      : null;
  }, { capture: true, passive: true });

  // dateNowRefresh.js owns the reload. This listener only releases the
  // private clock freeze after the same upward-swipe gesture.
  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || !event.changedTouches.length) {
      touchStartY = null;
      return;
    }

    const swipeDistance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;

    if (swipeDistance >= SWIPE_UP_THRESHOLD_PX && frozen) {
      frozen = false;
      lastRealNow = originalDateNow();
    }
  }, { capture: false, passive: true });
})();