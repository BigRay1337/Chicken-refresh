// A 30px upward swipe disables Date.now, then reloads using the
// existing 12304ms wait. Keep this separate from pageScript.js.
(function () {
  let currentConfig = null;
  let touchStartY = null;
  let refreshScheduled = false;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) {
      return;
    }

    currentConfig = data.config;

    // A swipe-triggered update sets this false. Schedule only once.
    if (currentConfig.cbDateNowChecked === false && refreshScheduled) {
      return;
    }
  });

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStartY = null;
      return;
    }
    touchStartY = event.touches[0].clientY;
  }, { passive: true });

  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || !currentConfig) {
      touchStartY = null;
      return;
    }

    const endY = event.changedTouches[0].clientY;
    const swipeUpDistance = touchStartY - endY;
    touchStartY = null;

    if (swipeUpDistance < 30 ||
        currentConfig.cbDateNowChecked !== true ||
        refreshScheduled) {
      return;
    }

    refreshScheduled = true;

    const updatedConfig = Object.assign({}, currentConfig, {
      cbDateNowChecked: false
    });

    // Notify pageScript.js and the extension's config listener that
    // Date.now is now disabled.
    currentConfig = updatedConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: updatedConfig
    }, "*");

    // Preserve the wait time already present in the source.
    window.setTimeout(function () {
      window.location.reload();
    }, 12304);
  }, { passive: true });
})();