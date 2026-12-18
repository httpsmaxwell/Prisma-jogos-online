// Level 1 lowers the cost of the background. Level 2 also trims particles.
const slowFrameMs = [28, 43];
const recoveryFrameMs = [0, 22, 36];
const interruptedFrameMs = 140;

export function createArenaPerformance() {
  let level = 0;
  let lastFrame;
  let longFrame = false;
  let pressure = 0;
  let recoveredWindows = 0;
  let recoveryFrame;

  function resetTiming() {
    lastFrame = undefined;
    longFrame = false;
    pressure = 0;
  }

  function cancelRecovery() {
    if (recoveryFrame !== undefined) cancelAnimationFrame(recoveryFrame);
    recoveryFrame = undefined;
  }

  function beginActivity() {
    cancelRecovery();
    resetTiming();
  }

  function sampleFrame(now) {
    const elapsed = lastFrame === undefined ? 0 : now - lastFrame;
    lastFrame = now;
    if (elapsed < 0 || document.hidden) {
      resetTiming();
      return level;
    }
    // Count long frames only after they repeat during visible activity.
    const repeatedLongFrame = longFrame;
    longFrame = elapsed >= interruptedFrameMs;
    if (longFrame && !repeatedLongFrame) return level;
    if (level < 2) {
      pressure = Math.max(0, pressure + (elapsed > slowFrameMs[level] ? 1 : -1));
      if (pressure >= 4) {
        level++;
        pressure = 0;
        recoveredWindows = 0;
      }
    }
    return level;
  }

  function endFlight({canSample, onChange}) {
    beginActivity();
    if (!level || document.hidden) return;
    let previous;
    let stable = 0, samples = 0;
    function sample(now) {
      recoveryFrame = undefined;
      if (document.hidden || !canSample()) return;
      if (previous !== undefined) {
        const duration = now - previous;
        if (duration >= interruptedFrameMs || duration <= 0) {
          recoveredWindows = 0;
          return;
        }
        samples++;
        if (duration <= recoveryFrameMs[level]) stable++;
        if (samples === 24) {
          recoveredWindows = stable >= 22 ? recoveredWindows + 1 : 0;
          if (recoveredWindows >= 2) {
            level--;
            recoveredWindows = 0;
            onChange(level);
          } else if (recoveredWindows > 0) {
            samples = stable = 0;
            previous = now;
            recoveryFrame = requestAnimationFrame(sample);
          }
          return;
        }
      }
      previous = now;
      recoveryFrame = requestAnimationFrame(sample);
    }
    recoveryFrame = requestAnimationFrame(sample);
  }

  function reset() {
    beginActivity();
    level = recoveredWindows = 0;
  }

  return {get level() { return level; }, beginActivity, sampleFrame, endFlight, resetTiming, reset};
}
