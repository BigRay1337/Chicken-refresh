// Refresh the game only after Performance is enabled and the user makes an
// exact zero-movement tap. Date.now is unfrozen (cbDateNowChecked=false) for
// that refresh and remains unfrozen after the document reloads.
(function () {
  const TAP_MOVEMENT_THRESHOLD_PX = 0;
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
  let performanceEnabled = false;
  let rafRefreshPending = false;
  let restoreRefreshConfig = false;
  let refreshPageLoaded = document.readyState === "complete";
  const RAF_REFRESH_SESSION_KEY = "__chicken_raf_refresh_pending";

  try {
    rafRefreshPending = sessionStorage.getItem(RAF_REFRESH_SESSION_KEY) === "1";
    restoreRefreshConfig = rafRefreshPending;
    if (rafRefreshPending) sessionStorage.removeItem(RAF_REFRESH_SESSION_KEY);
  } catch (error) {
    // Session storage may be unavailable in restricted browsing contexts.
  }

  function updateSpeedConfig(changes) {
    if (!latestConfig) return;
    const nextConfig = Object.assign({}, latestConfig, changes);
    latestConfig = nextConfig;
    window.postMessage({ command: "setSpeedConfig", config: nextConfig }, "*");
  }

  function setDateNowChecked(enabled) {
    updateSpeedConfig({ cbDateNowChecked: enabled });
  }

  function setRequestAnimationFrameEnabled(enabled) {
    updateSpeedConfig({ cbRequestAnimationFrameChecked: enabled });
  }

  let touchStartX = null;
  let touchStartY = null;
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

      // contentScript.js starts with default settings after a document reload.
      // Restore the Performance-on / Date.now-unfrozen state for this one
      // pending refresh before accepting the defaults as the active settings.
      if (restoreRefreshConfig) {
        restoreRefreshConfig = false;
        performanceEnabled = true;
        updateSpeedConfig({
          cbPerformanceNowChecked: true,
          cbDateNowChecked: false
        });
      } else {
        performanceEnabled = data.config.cbPerformanceNowChecked === true;

        // Performance OFF must leave Date.now frozen and must never refresh.
        if (!performanceEnabled && data.config.cbDateNowChecked !== true) {
          setDateNowChecked(true);
        }
      }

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
      // received the tap (which is replaced by location.reload()).
      refreshCheckActive = true;
      refreshActivitySeen = true;
      refreshStartedAt = nativeDateNow();
      lastActivityAt = refreshStartedAt;
      nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
    }
  }, { once: true });

  window.addEventListener("touchstart", function (event) {
    if (!event.touches || event.touches.length !== 1) {
      touchStartX = null;
      touchStartY = null;
      return;
    }
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  }, { capture: true, passive: true });

  // A zero-movement tap is the only refresh trigger. A swipe never refreshes.
  window.addEventListener("touchend", function (event) {
    if (
      touchStartX === null ||
      touchStartY === null ||
      !event.changedTouches ||
      event.changedTouches.length !== 1
    ) {
      touchStartX = null;
      touchStartY = null;
      return;
    }

    const deltaX = Math.abs(event.changedTouches[0].clientX - touchStartX);
    const deltaY = Math.abs(event.changedTouches[0].clientY - touchStartY);
    touchStartX = null;
    touchStartY = null;

    if (
      !performanceEnabled ||
      deltaX > TAP_MOVEMENT_THRESHOLD_PX ||
      deltaY > TAP_MOVEMENT_THRESHOLD_PX ||
      refreshCheckActive
    ) {
      return;
    }

    // Arm the refresh only after Performance is already ON and a true 0 px
    // tap occurs. Persist the pending state so the new document restores
    // Performance ON and Date.now unfrozen after contentScript initializes.
    rafRefreshPending = true;
    refreshPageLoaded = false;
    try {
      sessionStorage.setItem(RAF_REFRESH_SESSION_KEY, "1");
    } catch (error) {
      // Continue without session storage if it is unavailable.
    }

    refreshCheckActive = true;
    refreshActivitySeen = false;
    refreshStartedAt = nativeDateNow();
    lastActivityAt = refreshStartedAt;

    updateSpeedConfig({
      cbDateNowChecked: false,
      cbRequestAnimationFrameChecked: false
    });

    nativeSetTimeout(function () {
      window.location.reload();
    }, 0);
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

      refreshCheckActive = false;
      return;
    }

    // Keep waiting while loading or while detectable refresh activity continues.
    // Canvas-only refreshes that produce no network/DOM signals cannot be
    // reliably distinguished from a swipe that did not refresh the game.
    nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
  }
})();
