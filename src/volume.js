const SAVED_AS = 'weekly-beats-volume';

const ifAllowed = (action) => {
  try {
    return action();
  } catch {
    return null; // Some browsers block saved settings. The volume still works for this visit.
  }
};

// Levels run from 0 (silent) to 1 (full). Muting is not remembered, so nobody returns to a silent site.
export const createVolume = (storage) => {
  const saved = Number(ifAllowed(() => storage.getItem(SAVED_AS)));
  let audible = saved > 0 && saved <= 1 ? saved : 1;
  let muted = false;

  return {
    get level() { return muted ? 0 : audible; },
    set(level) {
      muted = level === 0;
      if (muted) return;
      audible = level;
      ifAllowed(() => storage.setItem(SAVED_AS, String(level)));
    },
    toggleMute() { muted = !muted; },
  };
};
