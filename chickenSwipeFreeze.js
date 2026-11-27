(function () {
  "use strict";

  // Additive freeze controller. dateNowRefresh.js remains unchanged and owns
  // the actual swipe-triggered reload and refresh-completion handling.
  const originalDateNow = Date.now.bind(Date);
  const SWIPE_UP_THRESHOLD_PX = 30;

  let frozen = false;
  let touchStartY = null;

  Date.now = function () {
    return frozen ? frozenValue : originalDateNow();
  };

  let frozenValue = originalDateNow();

  function freezeAfterLoad() {
    frozenValue = originalDateNow();
    frozen = true;
  }

  if (document.readyState === "complete") {
    freezeAfterLoad();
  } else {
    window.addEventListener("load", freezeAfterLoad, { once: true });
  }

  window.addEventListener("touchstart", function (event) {
    touchStartY = event.touches && event.touches.length === 1
      ? event.touches[0].clientY
      : null;
  }, { capture: true, passive: true });

  // dateNowRefresh.js has the same swipe threshold and performs the reload.
  // This listener only unfreezes Date.now; it does not start a second reload.
  window.addEventListener("touchend", function (event) {
    if (touchStartY === null || !event.changedTouches || !event.changedTouches.length) {
      touchStartY = null;
      return;
    }

    const swipeDistance = touchStartY - event.changedTouches[0].clientY;
    touchStartY = null;

    if (swipeDistance >= SWIPE_UP_THRESHOLD_PX && frozen) {
      frozen = false;
    }
  }, { capture: false, passive: true });
})();