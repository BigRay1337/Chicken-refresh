// A 30px upward swipe briefly disables Date.now, immediately
// enables it again, then reloads using the existing 12304ms wait.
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

    const disabledConfig = Object.assign({}, currentConfig, {
      cbDateNowChecked: false
    });

    // Send false first, then true immediately afterward.
    currentConfig = disabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig
    }, "*");

    const enabledConfig = Object.assign({}, disabledConfig, {
      cbDateNowChecked: true
    });

    currentConfig = enabledConfig;
    window.postMessage({
      command: "setSpeedConfig",
      config: enabledConfig
    }, "*");

    // Preserve the existing source wait time before browser refresh.
    window.setTimeout(function () {
      window.location.reload();
    }, 12304);
  }, { passive: true });
})();