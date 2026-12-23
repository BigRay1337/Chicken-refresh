// Refresh only the game iframe after an upward swipe of at least 30 pixels.
// The top-level browser page is never reloaded by this handler.
(function () {
  if (window === window.top) return;

  let speedConfig = null;
  let touchStartY = null;
  let refreshScheduled = false;

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (!data || data.command !== "setSpeedConfig" || !data.config) {
      return;
    }
    speedConfig = data.config;
  });

  function refreshGameFrame() {
    if (refreshScheduled || !speedConfig) return;
    refreshScheduled = true;

    const disabledConfig = {
      ...speedConfig,
      cbDateNowChecked: false,
    };
    const enabledConfig = {
      ...speedConfig,
      cbDateNowChecked: true,
    };

    // Apply Date.now=false, then restore Date.now=true before reloading
    // this iframe's document. The parent browser page remains untouched.
    window.postMessage({
      command: "setSpeedConfig",
      config: disabledConfig,
    }, "*");

    window.setTimeout(function () {
      window.postMessage({
        command: "setSpeedConfig",
        config: enabledConfig,
      }, "*");

      window.setTimeout(function () {
        window.location.reload();
      }, 0);
    }, 0);
  }

  window.addEventListener("touchstart", function (event) {
    if (!event.changedTouches || event.changedTouches.length === 0) return;
    touchStartY = event.changedTouches[0].clientY;
  }, { passive: true });

  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || event.changedTouches.length === 0) {
      touchStartY = null;
      return;
    }

    const touchEndY = event.changedTouches[0].clientY;
    const swipeDistance = touchStartY - touchEndY;
    touchStartY = null;

    if (swipeDistance >= 30) {
      refreshGameFrame();
    }
  }, { passive: true });

  window.addEventListener("touchcancel", function () {
    touchStartY = null;
  }, { passive: true });
})();
