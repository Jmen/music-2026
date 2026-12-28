// The screen on a track page, which can also fill the whole display.
import { el, icon } from './dom.js';
import { createScreen } from './screen.js';

const CONTROLS_STAY = 2500; // milliseconds

// `track` is the one the page is about. In full screen the stage follows the playlist instead.
export const createStage = (track, { player, rules, only, onMovedOn }) => {
  const screen = createScreen({ player, rules, only });
  const caption = el('p', { class: 'stage-title' });
  const sizeButton = el('button', { type: 'button', onclick: () => (node.classList.contains('filled') ? leave() : fill()) });
  const node = el('div', { class: 'stage', tabindex: '-1' }, screen.canvas, caption, sizeButton);
  screen.canvas.addEventListener('click', () => player.toggle(screen.track));

  let awake = null;
  let hideControls = 0;

  const show = async (next) => {
    caption.replaceChildren(next.title, el('span', {}, `Week ${next.week}`));
    const visual = await screen.show(next);
    if (!visual) return;
    node.dataset.visual = visual;
    node.classList.add('ready');
  };

  /* Full screen */

  const showSize = (filled) => {
    node.classList.toggle('filled', filled);
    document.body.classList.toggle('stage-filled', filled);
    sizeButton.replaceChildren(icon(filled ? 'shrink' : 'expand'));
    sizeButton.setAttribute('aria-label', filled ? 'Leave full screen' : 'Full screen');
  };
  const wake = () => {
    node.classList.remove('idle');
    clearTimeout(hideControls);
    if (node.classList.contains('filled')) hideControls = setTimeout(() => node.classList.add('idle'), CONTROLS_STAY);
  };
  const fill = () => {
    showSize(true);
    wake();
    node.focus({ preventScroll: true }); // so that the space bar plays and pauses, rather than pressing the button again
    // iPhones only allow videos in full screen, so there the stage just covers the page.
    node.requestFullscreen?.().catch(() => {});
    navigator.wakeLock?.request('screen').then((lock) => {
      if (node.classList.contains('filled')) awake = lock;
      else lock.release();
    }).catch(() => {});
  };
  const leave = () => {
    if (!node.classList.contains('filled')) return;
    showSize(false);
    wake();
    sizeButton.focus({ preventScroll: true });
    awake?.release().catch(() => {});
    awake = null;
    if (document.fullscreenElement === node) document.exitFullscreen().catch(() => {});
    if (screen.track.slug !== track.slug) onMovedOn(screen.track);
  };

  const onFullscreenChange = () => { if (document.fullscreenElement !== node) leave(); };
  const onKey = (event) => { if (event.key === 'Escape') leave(); };
  node.addEventListener('pointermove', wake);
  node.addEventListener('pointerdown', wake);
  node.addEventListener('focusin', wake);
  node.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('keydown', onKey);

  showSize(false);
  const ready = show(track);

  return {
    node,
    ready,
    show,
    // Called whenever something starts, stops, skips or changes track.
    update() {
      const movedOn = player.track && player.track.slug !== screen.track.slug;
      if (movedOn && node.classList.contains('filled')) show(player.track).catch(leave);
      else screen.refresh();
    },
    remove() {
      screen.remove();
      clearTimeout(hideControls);
      awake?.release().catch(() => {});
      document.body.classList.remove('stage-filled');
      document.removeEventListener('keydown', onKey);
    },
  };
};
