// How track pages keep up with the player.

// True when the open page is about the track that was playing, and another has taken over. A page opened to read about
// some other track is left alone.
export const leavesPageBehind = ({ page, before, now }) => Boolean(page) && page === before && page !== now;

// A track page has its own full player. The bar would only repeat it, unless something else is playing or it is out of view.
export const needsBar = ({ page, now, isInView }) => Boolean(now) && !(page === now && isInView);
