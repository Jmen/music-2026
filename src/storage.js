// Some browsers block saved settings. Everything still works for this visit, but nothing is remembered for the next.
export const ifAllowed = (action) => {
  try {
    return action();
  } catch {
    return null;
  }
};
