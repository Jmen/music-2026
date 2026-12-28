import { ifAllowed } from './storage.js';

// A choice that is on until someone switches it off, and is remembered for every page and the next visit.
export const createSetting = (storage, name) => {
  const savedAs = `weekly-beats-${name}`;
  let on = ifAllowed(() => storage.getItem(savedAs)) !== 'off';
  return {
    get on() { return on; },
    set(value) {
      on = value;
      ifAllowed(() => storage.setItem(savedAs, on ? 'on' : 'off'));
    },
  };
};
