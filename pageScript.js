function pageScript() {
  let speedConfig = {
    speed: 0,
    cbSetIntervalChecked: true,
    cbSetTimeoutChecked: false,
    cbPerformanceNowChecked: false,
    cbDateNowChecked: true,
    cbRequestAnimationFrameChecked: true,
  };

  const originalClearInterval = window.clearInterval;
  const originalClearTimeout = window.clearTimeout;
  const originalSetInterval = window.setInterval;
  const originalSetTimeout = window.setTimeout;
  const originalPerformanceNow = window.performance.now.bind(window.performance);

  let timers = [];

  function scaledDelay(timeout, enabled) {
    if (!enabled) return timeout;
    const speed = Number(speedConfig.speed);
    if (!Number.isFinite(speed) || speed <= 0) {
      // A zero speed means paused timers. Use the largest browser-safe delay
      // instead of dividing by zero (which browsers clamp to a rapid timer).
      return 2147483647;
    }
    return Math.min(2147483647, Math.max(0, timeout / speed));
  }

  const reloadTimers = () => {
    const newTimers = [];
    timers.forEach((timer) => {
      originalClearInterval(timer.id);
      if (timer.customTimerId) originalClearInterval(timer.customTimerId);

      if (!timer.finished) {
        timer.customTimerId = originalSetInterval(
          timer.handler,
          scaledDelay(timer.timeout, speedConfig.cbSetIntervalChecked),
          ...timer.args
        );
        newTimers.push(timer);
      }
    });
    timers = newTimers;
  };

  window.addEventListener("message", (event) => {
    const data = event && event.data;
    if (data && data.command === "setSpeedConfig" && data.config) {
      speedConfig = Object.assign({}, speedConfig, data.config);
      reloadTimers();
    }
  });

  window.postMessage({ command: "getSpeedConfig" }, "*");

  window.clearInterval = (id) => {
    originalClearInterval(id);
    timers.forEach((timer) => {
      if (timer.id == id) {
        timer.finished = true;
        if (timer.customTimerId) originalClearInterval(timer.customTimerId);
      }
    });
  };

  window.clearTimeout = (id) => {
    originalClearTimeout(id);
    timers.forEach((timer) => {
      if (timer.id == id) {
        timer.finished = true;
        if (timer.customTimerId) originalClearTimeout(timer.customTimerId);
      }
    });
  };

  window.setInterval = (handler, timeout, ...args) => {
    const delay = Number(timeout) || 0;
    const id = originalSetInterval(
      handler,
      scaledDelay(delay, speedConfig.cbSetIntervalChecked),
      ...args
    );
    timers.push({
      id,
      handler,
      timeout: delay,
      args,
      finished: false,
      customTimerId: null,
    });
    return id;
  };

  window.setTimeout = (handler, timeout, ...args) => {
    const delay = Number(timeout) || 0;
    return originalSetTimeout(
      handler,
      scaledDelay(delay, speedConfig.cbSetTimeoutChecked),
      ...args
    );
  };

  // Keep performance.now monotonic and allow its own checkbox to control speed.
  (function () {
    let adjustedValue = null;
    let previousNativeValue = null;

    window.performance.now = () => {
      const nativeValue = originalPerformanceNow();
      if (adjustedValue === null) {
        adjustedValue = nativeValue;
      } else {
        const elapsed = Math.max(0, nativeValue - previousNativeValue);
        const speed = Number(speedConfig.speed);
        const rate = speedConfig.cbPerformanceNowChecked &&
          Number.isFinite(speed) && speed >= 0 ? speed : 1;
        adjustedValue += elapsed * rate;
      }
      previousNativeValue = nativeValue;
      return adjustedValue;
    };
  })();

  // Do not replace requestAnimationFrame. The browser's native RAF is needed
  // for the game renderer and its loading loop. Date.now is managed by
  // dateNowFix.js, avoiding competing clock overrides.
}

pageScript();
