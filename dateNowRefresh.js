// Detect a completely stationary touch (exactly 0 px on both axes) as the refresh trigger. Keep Date.now enabled while
// the refresh produces network/DOM activity, then disable it after requests
// finish and the page has been quiet. This does not reload the browser tab.
(function () {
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
      // received the touch (which is replaced by location.reload()).
      refreshCheckActive = true;
      refreshActivitySeen = true;
      refreshStartedAt = nativeDateNow();
      lastActivityAt = refreshStartedAt;
      nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
    }
  }, { once: true });

  let zeroPixelRefreshStarted = false;

  function startZeroPixelRefresh() {
    if (zeroPixelRefreshStarted) return;
    zeroPixelRefreshStarted = true;

    // Refresh only the frame receiving the touch (the game frame when embedded).
    // Any touch starts the refresh immediately; movement and direction do not matter.
    rafRefreshPending = true;
    refreshPageLoaded = false;
    try {
      sessionStorage.setItem(RAF_REFRESH_SESSION_KEY, "1");
    } catch (error) {
      // Continue if session storage is unavailable.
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
    refreshActivitySeen = false;
    refreshStartedAt = nativeDateNow();
    lastActivityAt = refreshStartedAt;

    // No tap precision, movement threshold, or delay is required.
    nativeSetTimeout(function () {
      window.location.reload();
    }, 0);
  }

  // Swipe up 30 px once to arm the stationary-touch sequence.
  // Three completed stationary 0-pixel touches are followed by a fourth.
  // Refresh 10% into the fourth hold, using the average duration of the first three.
  const QUALIFYING_SWIPE_UP_PX = 30;
  const ZERO_PIXEL_TOLERANCE_PX = 8;
  const ZERO_PIXEL_TOUCH_WINDOW_MS = 700;
  const REQUIRED_ZERO_PIXEL_TOUCHES = 3;
  const FINAL_ZERO_PIXEL_HOLD_FRACTION = 0.10;
  let swipeStart = null;
  let activePointerId = null;
  let touchRefreshArmed = false;
  let zeroPixelTouchCount = 0;
  let lastZeroPixelTouchAt = 0;
  let zeroPixelTouchDurationTotal = 0;
  let finalHoldTimer = null;

  function cancelFinalHold() {
    if (finalHoldTimer !== null) {
      window.clearTimeout(finalHoldTimer);
      finalHoldTimer = null;
    }
  }

  function finishSwipe(currentX, currentY) {
    if (!swipeStart) return;
    const upwardDistance = swipeStart.y - currentY;
    swipeStart = null;
    activePointerId = null;

    if (upwardDistance >= QUALIFYING_SWIPE_UP_PX) {
      touchRefreshArmed = true;
      zeroPixelTouchCount = 0;
      lastZeroPixelTouchAt = 0;
      zeroPixelTouchDurationTotal = 0;
    }
  }

  function beginZeroPixelTouch(x, y) {
    if (zeroPixelTouchCount >= REQUIRED_ZERO_PIXEL_TOUCHES) {
      cancelFinalHold();
      const averageTouchDuration = zeroPixelTouchDurationTotal / REQUIRED_ZERO_PIXEL_TOUCHES;
      const finalHoldDelay = averageTouchDuration * FINAL_ZERO_PIXEL_HOLD_FRACTION;
      swipeStart = { x: x, y: y, finalHold: true, startedAt: nativeDateNow() };
      finalHoldTimer = nativeSetTimeout(function () {
        if (!swipeStart || !swipeStart.finalHold) return;
        swipeStart = null;
        activePointerId = null;
        touchRefreshArmed = false;
        zeroPixelTouchCount = 0;
        lastZeroPixelTouchAt = 0;
        zeroPixelTouchDurationTotal = 0;
        startZeroPixelRefresh();
      }, finalHoldDelay);
      return true;
    }

    const now = nativeDateNow();
    if (
      zeroPixelTouchCount > 0 &&
      now - lastZeroPixelTouchAt > ZERO_PIXEL_TOUCH_WINDOW_MS
    ) {
      zeroPixelTouchCount = 0;
      zeroPixelTouchDurationTotal = 0;
    }

    swipeStart = { x: x, y: y, zeroPixelCandidate: true };
    return false;
  }

  function finishZeroPixelTouch(x, y) {
    if (!swipeStart) return false;
    if (swipeStart.finalHold) {
      cancelFinalHold();
      swipeStart = null;
      activePointerId = null;
      return true;
    }
    if (!swipeStart.zeroPixelCandidate) return false;

    const movementX = Math.abs(x - swipeStart.x);
    const movementY = Math.abs(y - swipeStart.y);
    const isStationaryTouch =
      movementX <= ZERO_PIXEL_TOLERANCE_PX &&
      movementY <= ZERO_PIXEL_TOLERANCE_PX;
    const touchDuration = Math.max(0, nativeDateNow() - swipeStart.startedAt);

    swipeStart = null;
    activePointerId = null;
    if (!isStationaryTouch) return true;

    const now = nativeDateNow();
    if (
      zeroPixelTouchCount > 0 &&
      now - lastZeroPixelTouchAt > ZERO_PIXEL_TOUCH_WINDOW_MS
    ) {
      zeroPixelTouchCount = 0;
      zeroPixelTouchDurationTotal = 0;
    }

    zeroPixelTouchDurationTotal += touchDuration;
    zeroPixelTouchCount += 1;
    lastZeroPixelTouchAt = now;

    // After three completed stationary touches, the fourth must remain
    // stationary until 10% of their average touch duration has elapsed.
    return true;
  }

  if (typeof window.PointerEvent === "function") {
    window.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "touch") return;

      if (touchRefreshArmed) {
        beginZeroPixelTouch(event.clientX, event.clientY);
        activePointerId = event.pointerId;
        return;
      }
      if (swipeStart !== null) return;
      swipeStart = { x: event.clientX, y: event.clientY };
      activePointerId = event.pointerId;
    }, { capture: true, passive: true });

    window.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "touch" || event.pointerId !== activePointerId) return;
      if (!swipeStart || !swipeStart.finalHold) return;
      if (
        Math.abs(event.clientX - swipeStart.x) > ZERO_PIXEL_TOLERANCE_PX ||
        Math.abs(event.clientY - swipeStart.y) > ZERO_PIXEL_TOLERANCE_PX
      ) {
        cancelFinalHold();
        swipeStart = null;
        activePointerId = null;
      }
    }, { capture: true, passive: true });

    window.addEventListener("pointerup", function (event) {
      if (event.pointerType !== "touch" || event.pointerId !== activePointerId) return;
      if (swipeStart && (swipeStart.zeroPixelCandidate || swipeStart.finalHold)) {
        finishZeroPixelTouch(event.clientX, event.clientY);
      } else {
        finishSwipe(event.clientX, event.clientY);
      }
    }, { capture: true, passive: true });

    window.addEventListener("pointercancel", function (event) {
      if (event.pointerId === activePointerId) {
        cancelFinalHold();
        swipeStart = null;
        activePointerId = null;
      }
    }, { capture: true, passive: true });
  } else {
    // Touch Events fallback for browsers without Pointer Events.
    window.addEventListener("touchstart", function (event) {
      if (!event.touches.length) return;
      const touch = event.touches[0];

      if (touchRefreshArmed) {
        beginZeroPixelTouch(touch.clientX, touch.clientY);
        return;
      }
      if (swipeStart !== null) return;
      swipeStart = { x: touch.clientX, y: touch.clientY };
    }, { capture: true, passive: true });

    window.addEventListener("touchmove", function (event) {
      if (!swipeStart || !swipeStart.finalHold || !event.touches.length) return;
      const touch = event.touches[0];
      if (
        Math.abs(touch.clientX - swipeStart.x) > ZERO_PIXEL_TOLERANCE_PX ||
        Math.abs(touch.clientY - swipeStart.y) > ZERO_PIXEL_TOLERANCE_PX
      ) {
        cancelFinalHold();
        swipeStart = null;
        activePointerId = null;
      }
    }, { capture: true, passive: true });

    window.addEventListener("touchend", function (event) {
      if (!swipeStart || !event.changedTouches.length) return;
      const touch = event.changedTouches[0];
      if (swipeStart.zeroPixelCandidate || swipeStart.finalHold) {
        finishZeroPixelTouch(touch.clientX, touch.clientY);
      } else {
        finishSwipe(touch.clientX, touch.clientY);
      }
    }, { capture: true, passive: true });

    window.addEventListener("touchcancel", function () {
      cancelFinalHold();
      swipeStart = null;
      activePointerId = null;
    }, { capture: true, passive: true });
  }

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
    // reliably distinguished from a touch that did not refresh the game.
    nativeSetTimeout(checkRefreshCompletion, CHECK_INTERVAL_MS);
  }
})();