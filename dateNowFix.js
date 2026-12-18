// Correct Date.now behavior without modifying pageScript.js.
// Checked: apply the configured speed (speed 0 freezes the clock).
// Unchecked: let Date.now advance at normal browser time.
(function () {
  "use strict";

  const nativeDateNow = window.__chickenNativeDateNow;
  if (typeof nativeDateNow !== "function") {
    console.error("[Chicken-refresh] Native Date.now capture is missing; Date.now fix skipped.");
    return;
  }

  let config = {
    speed: 0,
    cbDateNowChecked: true
  };
  let lastNativeValue = nativeDateNow();
  let dateNowValue = lastNativeValue;

  function syncClock() {
    const nativeValue = nativeDateNow();
    const elapsed = Math.max(0, nativeValue - lastNativeValue);
    const rate = config.cbDateNowChecked
      ? (Number.isFinite(Number(config.speed)) ? Number(config.speed) : 1)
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

    // Preserve continuity when the popup or swipe logic changes the settings.
    syncClock();
    config = Object.assign({}, config, data.config);
  }, true);

  // Pick up the initial settings posted by pageScript.js / contentScript.js.
  window.postMessage({ command: "getSpeedConfig" }, "*");
})();
