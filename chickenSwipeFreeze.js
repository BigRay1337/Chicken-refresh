(function () {
  "use strict";

  // dateNowValue remains the speed multiplier. The clock is frozen by
  // default, released by the swipe refresh config, and frozen again when
  // dateNowRefresh.js reports that the refresh has completed.
  const originalDateNow = Date.now.bind(Date);
  const DEFAULT_SPEED = 0.259999999990;

  let dateNowValue = DEFAULT_SPEED;
  let frozen = true;
  let virtualNow = originalDateNow();
  let lastRealNow = virtualNow;

  function advanceClock() {
    const realNow = originalDateNow();
    const elapsed = Math.max(0, realNow - lastRealNow);
    lastRealNow = realNow;

    if (!frozen) {
      // Preserve the negative dateNowValue speed behavior.
      virtualNow += elapsed * -dateNowValue;
    }

    return Math.floor(virtualNow);
  }

  Date.now = function () {
    return advanceClock();
  };

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) return;

    // Re-anchor before changing speed or freeze state so no elapsed time
    // is accidentally applied using the previous setting.
    advanceClock();

    const configuredSpeed = Number(data.config.speed);
    dateNowValue = Number.isFinite(configuredSpeed) && configuredSpeed >= 0
      ? configuredSpeed
      : DEFAULT_SPEED;

    // dateNowRefresh.js sends false on swipe-up and true after refresh settles.
    frozen = data.config.cbDateNowChecked !== false;
    lastRealNow = originalDateNow();
  });
})();
