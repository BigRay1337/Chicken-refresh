// Detect a stationary screen tap (0-pixel tap) to refresh the game. Keep Date.now enabled while
// the refresh produces network/DOM activity, then disable it after requests
// finish and the page has been quiet. This does not reload the browser tab.
(function () {
  const TAP_MOVE_TOLERANCE_PX = 0;
  const QUIET_WINDOW_MS = 750;
  const MIN_REFRESH_WINDOW_MS = 750;
  const CHECK_INTERVAL_MS = 50;
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeDateNow = Date.now.bind(Date);
  const nativeFetch = typeof window.fetch === "function"
    ? window.fetch.bind(window)
    : null;
  const NativeXHR = window.XMLHttpRequest;

  let latestConfig = null;
  let rafRefreshPending = false;
  let refreshPageLoaded = document.readyState === "complete";
  const RAF_REFRESH_SESSION_KEY = "__chicken_raf_refresh_pending";

  try {
    rafRefreshPending = sessionStorage.getItem(RAF_REFRESH_SESSION_KEY) === "1";
    if (rafRefreshPending) sessionStorage.removeItem(RAF_REFRESH_SESSION_KEY);
  } catch (error) {
    // Session storage may be unavailable in restricted browsing contexts.
  }

  function setRequestAnimationFrameEnabled(enabled) {
    if (!latestConfig) return;
    const nextConfig = Object.assign({}, latestConfig, {
      cbRequestAnimationFrameChecked: enabled
    });
    latestConfig = nextConfig;
    window.postMessage({ command: "setSpeedConfig", config: nextConfig }, "*");
  }

  let touchStartPoint = null;
  let refreshCheckActive = rafRefreshPending;
  let refreshActivitySeen = rafRefreshPending;
  let pendingRequests = 0;
  let refreshStartedAt = rafRefreshPending ? nativeDateNow() : 0;
  let lastActivityAt = refreshStartedAt;
  let domObserver = null;
  let pageLoadSeen = document.readyState === "complete";

  function markActivity() {
    if (!refreshCheckActive) return;
    refreshActivitySeen = true;
    lastActivityAt = nativeDateNow();
  }

  window.addEventListener("load", function () {
    pageLoadSeen = true;
    markActivity();
  }, { once: true });

  document.addEventListener("readystatechange", function () {
    if (document.readyState === "complete") {
      pageLoadSeen = true;
      markActivity();
    }
  });

  if (nativeFetch) {
    window.fetch = function () {
      pendingRequests += 1;
      markActivity();
      let request;
      try {
        request = nativeFetch.apply(this, arguments);
      } catch (error) {
        pendingRequests = Math.max(0, pendingRequests - 1);
        markActivity();
        throw error;
      }
      return request.then(
        function (response) {
          pendingRequests = Math.max(0, pendingRequests - 1);
          markActivity();
          return response;
        },
        function (error) {
          pendingRequests = Math.max(0, pendingRequests - 1);
          markActivity();
          throw error;
        }
      );
    };
  }

  if (NativeXHR && NativeXHR.prototype) {
    const originalOpen = NativeXHR.prototype.open;
    const originalSend = NativeXHR.prototype.send;

    NativeXHR.prototype.open = function () {
      this.__dateNowRefreshTracked = false;
      return originalOpen.apply(this, arguments);
    };

    NativeXHR.prototype.send = function () {
      if (!this.__dateNowRefreshTracked) {
        this.__dateNowRefreshTracked = true;
        pendingRequests += 1;
        markActivity();

        const finish = () => {
          if (!this.__dateNowRefreshTracked) return;
          this.__dateNowRefreshTracked = false;
          pendingRequests = Math.max(0, pendingRequests - 1);
          markActivity();
        };

        this.addEventListener("loadend", finish, { once: true });
        this.addEventListener("error", finish, { once: true });
        this.addEventListener("abort", finish, { once: true });
      }

      try {
        return originalSend.apply(this, arguments);
      } catch (error) {
        if (this.__dateNowRefreshTracked) {
          this.__dateNowRefreshTracked = false;
          pendingRequests = Math.max(0, pendingRequests - 1);
          markActivity();
        }
        throw error;
      }
    };
  }

  function observePage() {
    if (domObserver || !document.documentElement) return;
    domObserver = new MutationObserver(function () {
      markActivity();
    });
    domObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true
    });
  }

  if (document.documentElement) {
    observePage();
  } else {
    document.addEventListener("DOMContentLoaded", observePage, { once: true });
  }

  window.addEventListener("message", function (event) {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      latestConfig = data.config;
      if (rafRefreshPending) {
        // Keep RAF unfrozen during document initialization. Enable it only
        // after load, including when the config arrives after the load event.
        setRequestAnimationFrameEnabled(refreshPageLoaded);
      }
    }
  });

  window.addEventListener("load", function () {
    refreshPageLoaded = true;
    if (rafRefreshPending) {
      setRequestAnimationFrameEnabled(true);
      // Begin checking on the refreshed document, not the document that
      // received the swipe (which is replaced by location.reload()).
      refreshCheckActive = true;
      refreshActivitySeen = true;
      refreshStartedAt = nativeDateNow();
      lastActivityAt = refreshStartedAt;
      nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
    }
  }, { once: true });

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStartPoint = null;
      return;
    }
    touchStartPoint = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    };
  }, { capture: true, passive: true });

  // Bubble phase lets the game's touchend handler finish before tap refresh runs.
  window.addEventListener("touchend", function (event) {
    if (touchStartPoint === null || !event.changedTouches || !event.changedTouches.length) {
      touchStartPoint = null;
      return;
    }

    const touchEnd = event.changedTouches[0];
    const deltaX = touchEnd.clientX - touchStartPoint.x;
    const deltaY = touchEnd.clientY - touchStartPoint.y;
    const tapMovement = Math.hypot(deltaX, deltaY);
    touchStartPoint = null;

    // Only a stationary tap counts; movement beyond the tolerance is a swipe.
    // Performance must be enabled before a tap can start any refresh.
    if (
      tapMovement > TAP_MOVE_TOLERANCE_PX ||
      refreshCheckActive ||
      !latestConfig ||
      latestConfig.cbPerformanceNowChecked !== true
    ) {
      return;
    }

    // Preserve the current Date.now/RAF settings so a cancelled refresh can
    // restore them if Performance is switched off during the short delay.
    const configBeforeTap = Object.assign({}, latestConfig);

    // A tap starts the game refresh only while Performance is enabled.
    rafRefreshPending = true;
    refreshPageLoaded = false;
    try {
      sessionStorage.setItem(RAF_REFRESH_SESSION_KEY, "1");
    } catch (error) {
      // The current-page enable still works if session storage is unavailable.
    }

    if (latestConfig) {
      const tapConfig = Object.assign({}, latestConfig, {
        cbDateNowChecked: false,
        cbRequestAnimationFrameChecked: false
      });
      latestConfig = tapConfig;
      window.postMessage({ command: "setSpeedConfig", config: tapConfig }, "*");
    }

    refreshCheckActive = true;
    nativeSetTimeout(function () {
      // Re-check the live toggle immediately before reloading. If Performance
      // was switched off after the tap, cancel the pending refresh.
      if (!latestConfig || latestConfig.cbPerformanceNowChecked !== true) {
        rafRefreshPending = false;
        refreshCheckActive = false;
        // The refresh was cancelled: undo the temporary freeze applied by the tap.
        const restoredConfig = Object.assign({}, latestConfig || configBeforeTap, {
          cbDateNowChecked: configBeforeTap.cbDateNowChecked,
          cbRequestAnimationFrameChecked: configBeforeTap.cbRequestAnimationFrameChecked
        });
        latestConfig = restoredConfig;
        window.postMessage({ command: "setSpeedConfig", config: restoredConfig }, "*");
        try {
          sessionStorage.removeItem(RAF_REFRESH_SESSION_KEY);
        } catch (error) {
          // Session storage may be unavailable.
        }
        return;
      }
      window.location.reload();
    }, 50);

    refreshActivitySeen = false;
    refreshStartedAt = nativeDateNow();
    lastActivityAt = refreshStartedAt;

    nativeSetTimeout(checkRefreshCompletion, 0);
  }, { capture: false, passive: true });

  function checkRefreshCompletion() {
    if (!refreshCheckActive) return;

    const now = nativeDateNow();
    const minimumRefreshWindowPassed = now - refreshStartedAt >= MIN_REFRESH_WINDOW_MS;
    const quietLongEnough = now - lastActivityAt >= QUIET_WINDOW_MS;
    const documentLoaded = pageLoadSeen || document.readyState === "complete";

    if (
      minimumRefreshWindowPassed &&
      documentLoaded &&
      refreshActivitySeen &&
      pendingRequests === 0 &&
      quietLongEnough
    ) {
      // At the end of the game refresh, briefly disable RAF and immediately
      // re-enable it so the final state is enabled.
      setRequestAnimationFrameEnabled(false);
      setRequestAnimationFrameEnabled(true);
      rafRefreshPending = false;

      if (latestConfig) {
        const disabledConfig = Object.assign({}, latestConfig, {
          cbDateNowChecked: false
        });
        latestConfig = disabledConfig;
        window.postMessage({ command: "setSpeedConfig", config: disabledConfig }, "*");

        const enabledConfig = Object.assign({}, disabledConfig, {
          cbDateNowChecked: true
        });
        latestConfig = enabledConfig;
        window.postMessage({ command: "setSpeedConfig", config: enabledConfig }, "*");
      }
      refreshCheckActive = false;
      return;
    }

    // Keep waiting while loading or while detectable refresh activity continues.
    // Canvas-only refreshes that produce no network/DOM signals cannot be
    // reliably distinguished from a swipe that did not refresh the game.
    nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
  }
})();


