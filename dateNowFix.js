// Owns the Date.now override. pageScript.js deliberately leaves Date.now
// untouched so there is exactly one clock implementation.
(function () {
  "use strict";

  const nativeDateNow = Date.now.bind(Date);
  let config = {
    speed: 0,
    cbDateNowChecked: true
  };

  let lastNativeValue = nativeDateNow();
  let dateNowValue = lastNativeValue;

  function syncClock() {
    const nativeValue = nativeDateNow();
    const elapsed = Math.max(0, nativeValue - lastNativeValue);
    const configuredSpeed = Number(config.speed);
    const rate = config.cbDateNowChecked
      ? (Number.isFinite(configuredSpeed) && configuredSpeed >= 0
          ? configuredSpeed
          : 1)
      : 1;

    dateNowValue += elapsed * rate;
    lastNativeValue = nativeValue;
  }

  Date.now = function () {
    syncClock();
    return Math.floor(dateNowValue);
  };

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) return;

    // Maintain clock continuity when the popup or swipe handler changes state.
    syncClock();
    config = Object.assign({}, config, data.config);
  }, true);

  // Request the current popup configuration after installing the listener.
  window.postMessage({ command: "getSpeedConfig" }, "*");
})();
