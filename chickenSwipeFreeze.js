(function () {
  "use strict";

  // Keep the clock state private. dateNowValue is the speed multiplier,
  // not a timestamp: 1 = normal, 0.5 = half speed, 2 = double speed.
  const originalDateNow = Date.now.bind(Date);
  const DEFAULT_SPEED = 0.259999999990;

  let dateNowValue = DEFAULT_SPEED;
  let virtualNow = originalDateNow();
  let lastRealNow = virtualNow;

  function advanceClock() {
    const realNow = originalDateNow();
    const elapsed = Math.max(0, realNow - lastRealNow);
    lastRealNow = realNow;

    virtualNow -= elapsed * dateNowValue;

    return Math.floor(virtualNow);
  }

  Date.now = function () {
    return advanceClock();
  };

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

})();
