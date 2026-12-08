// Visibility and pagehide share one departure until the page is visible again.
// No blur handler: opening the mobile keyboard is not a departure.
export function createStopVisibility({active,onExit,onReturn = () => {},initialAway = false}) {
  let away = Boolean(initialAway);
  return {
    get away() { return away; },
    restore(value) { away = Boolean(value); },
    hide() {
      if (away || !active()) return false;
      away = true;
      onExit();
      return true;
    },
    show() {
      if (!away) return false;
      away = false;
      onReturn();
      return true;
    },
  };
}
