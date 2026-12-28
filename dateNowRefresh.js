(function () {
  const SWIPE_THRESHOLD_PX = 30;
  const SWIPE_DELAY_MS = 0;
  const BROWSER_REFRESH_AFTER_GAME_COMMAND = "chicken-refresh-browser-after-game";

  // Install iframe load listeners before a swipe can trigger navigation.
  if (window.top === window) {
    let frameToWaitFor = null;

    function watchGameFrames() {
      document.querySelectorAll("iframe").forEach((frame) => {
        if (frame.dataset.chickenRefreshWatched === "true") return;
        frame.dataset.chickenRefreshWatched = "true";

        frame.addEventListener("load", () => {
          if (
            frameToWaitFor &&
            frame.contentWindow === frameToWaitFor
          ) {
            frameToWaitFor = null;
            window.location.reload();
          }
        });
      });
    }

    watchGameFrames();

    // Also cover iframes inserted after the page initially loads.
    const frameObserver = new MutationObserver(watchGameFrames);
    frameObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    window.addEventListener("message", (event) => {
      if (
        event.data?.command === BROWSER_REFRESH_AFTER_GAME_COMMAND &&
        event.source
      ) {
        frameToWaitFor = event.source;
      }
    });

    return;
  }

  function setDateNowChecked(enabled) {
    window.postMessage({
      command: "setSpeedConfig",
      config: {
        cbDateNowChecked: enabled,
      },
    });
  }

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
      // Tell the top frame which game iframe is about to reload.
      // Its load listener is already installed before this navigation.
      window.top.postMessage({
        command: BROWSER_REFRESH_AFTER_GAME_COMMAND,
      }, "*");

      // Refresh the game first; the top frame refreshes after its load event.
      setDateNowChecked(false);
      window.location.reload();
    }, SWIPE_DELAY_MS);
  }, { passive: true });
})();
