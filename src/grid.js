import { buildYear, lengthLevel, weekStatus } from './activity.js';
import { clock, el, formatDate } from './dom.js';

const shortDay = (date) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' });

const emptyWeekTip = ({ week, lastDay }, status) => ({
  missed: `Week ${week}, no track`,
  open: `Week ${week}, open until ${shortDay(lastDay)}`,
  ahead: `Week ${week}, still to come`,
})[status];

const litPad = (track, onPlay) => el('button', {
  type: 'button',
  class: `pad level-${lengthLevel(track.seconds)}`,
  'data-slug': track.slug,
  'data-play': true,
  'data-tip': `${track.title}\nWeek ${track.week}, ${shortDay(track.postedAt)}, ${clock(track.seconds)}`,
  onclick: () => onPlay(track),
}, String(track.week));

// One pad per week, 13 to a row, so each row is a quarter of the year.
export const renderGrid = (container, { tracks, now, onPlay }) => {
  const quarters = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'].map((quarter, index) => (
    el('span', { class: 'quarter', style: `grid-row:${index + 1}` }, quarter)));
  const pads = buildYear(tracks).map((entry) => {
    if (entry.track) return litPad(entry.track, onPlay);
    const status = weekStatus(entry, now);
    return el('span', { class: `pad ${status}`, 'data-tip': emptyWeekTip(entry, status) }, String(entry.week));
  });
  container.replaceChildren(...quarters, ...pads);
};

// One shared tooltip for every pad, shown on hover and on keyboard focus.
export const setUpTips = (container, tip) => {
  const hide = () => { tip.hidden = true; };
  const show = ({ target, pointerType }) => {
    const pad = target.closest('[data-tip]');
    if (!pad || pointerType === 'touch') return hide();
    const [title, detail] = pad.dataset.tip.split('\n');
    tip.replaceChildren(el('strong', {}, title), ...(detail ? [el('span', {}, detail)] : []));
    tip.hidden = false;
    const box = pad.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const middle = Math.min(Math.max(box.left + box.width / 2, half + 8), document.documentElement.clientWidth - half - 8);
    tip.style.left = `${middle - half}px`;
    tip.style.top = `${box.top - tip.offsetHeight - 8}px`;
    return undefined;
  };
  container.addEventListener('pointerover', show);
  container.addEventListener('focusin', show);
  container.addEventListener('pointerleave', hide);
  container.addEventListener('focusout', hide);
  window.addEventListener('scroll', hide, { passive: true });
};
