import { ifAllowed } from './storage.js';

const SAVED_AS = 'weekly-beats-auto-play';

// Whether the next track plays by itself when one ends on its page. It does unless someone has switched that off.
export const createAutoPlay = (storage) => {
  let on = ifAllowed(() => storage.getItem(SAVED_AS)) !== 'off';
  return {
    get on() { return on; },
    set(value) {
      on = value;
      ifAllowed(() => storage.setItem(SAVED_AS, on ? 'on' : 'off'));
    },
  };
};
