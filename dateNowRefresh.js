(function () {
  const SWIPE_THRESHOLD_PX = 30;
  const SWIPE_DELAY_MS = 0;
  const BROWSER_REFRESH_AFTER_GAME_COMMAND = "chicken-refresh-browser-after-game";

  // The top frame waits for the game iframe to finish reloading, then
  // immediately reloads the browser page.
  if (window.top === window) {
    let frameToWaitFor = null;

    window.addEventListener("message", (event) => {
      if (
        event.data?.command === BROWSER_REFRESH_AFTER_GAME_COMMAND &&
        event.source
      ) {
        frameToWaitFor = event.source;
      }
    });

    window.addEventListener("load", (event) => {
      if (!frameToWaitFor) return;

      const loadedFrame = event.target;
      if (
        loadedFrame &&
        loadedFrame.tagName === "IFRAME" &&
        loadedFrame.contentWindow === frameToWaitFor
      ) {
        frameToWaitFor = null;
        window.location.reload();
      }
    }, true);

    return;
  }

  let cbDateNowChecked = true;

  function setDateNowChecked(enabled) {
    cbDateNowChecked = enabled;

    window.postMessage({
      command: "setSpeedConfig",
      config: {
        cbDateNowChecked: enabled,
      },
    });
  }

  window.addEventListener("message", (event) => {
    if (!event.data) return;

    if (
      event.data.command === "setSpeedConfig" &&
      typeof event.data.config?.cbDateNowChecked === "boolean"
    ) {
      cbDateNowChecked = event.data.config.cbDateNowChecked;
    }
  });

  window.postMessage({ command: "getSpeedConfig" });

  let swipeStartX = null;
  let swipeStartY = null;

  window.addEventListener("touchstart", (event) => {
    if (!event.touches || event.touches.length !== 1) return;

    swipeStartX = event.touches[0].clientX;
    swipeStartY = event.touches[0].clientY;
  }, { passive: true });

  window.addEventListener("touchend", (event) => {
    if (swipeStartX === null || swipeStartY === null) return;
    if (!event.changedTouches || event.changedTouches.length !== 1) return;

    const endX = event.changedTouches[0].clientX;
    const endY = event.changedTouches[0].clientY;
    const deltaX = endX - swipeStartX;
    const deltaY = endY - swipeStartY;

    swipeStartX = null;
    swipeStartY = null;

    if (
      deltaY > -SWIPE_THRESHOLD_PX ||
      Math.abs(deltaX) > Math.abs(deltaY)
    ) {
      return;
    }

    setTimeout(() => {
      // First refresh this game frame.
      setDateNowChecked(false);

      // Arm the top frame before reloading the game iframe.
      window.top.postMessage({
        command: BROWSER_REFRESH_AFTER_GAME_COMMAND,
      }, "*");

      window.location.reload();
    }, SWIPE_DELAY_MS);
  }, { passive: true });
})();
