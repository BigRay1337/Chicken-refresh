(function () {
  "use strict";

  // Keep the clock state private. dateNowValue is the speed multiplier,
  // not a timestamp: 1 = normal, 0.5 = half speed, 2 = double speed.
  const originalDateNow = Date.now.bind(Date);
  const SWIPE_UP_THRESHOLD_PX = 30;
  const DEFAULT_SPEED = 0.259999999990;

  let frozen = false;
  let touchStartY = null;
  let dateNowValue = DEFAULT_SPEED;
  let virtualNow = originalDateNow();
  let lastRealNow = virtualNow;

  function advanceClock() {
    const realNow = originalDateNow();
    const elapsed = Math.max(0, realNow - lastRealNow);
    lastRealNow = realNow;

    if (!frozen) {
      virtualNow += elapsed * -dateNowValue;
    }

    return Math.floor(virtualNow);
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

  // Read the extension's existing speed setting. A valid zero is preserved
  // as a stopped clock; missing or invalid values use the fallback speed.
  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) return;

    advanceClock();
    const configuredSpeed = Number(data.config.speed);
    dateNowValue = Number.isFinite(configuredSpeed) && configuredSpeed >= 0
      ? configuredSpeed
      : DEFAULT_SPEED;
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
