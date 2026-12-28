import { buildYear, lengthLevel, weekStatus } from './activity.js';
import { clock, el, formatDate } from './dom.js';

const shortDay = (date) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' });

const emptyWeekTip = ({ week, lastDay }, status) => ({
  missed: `Week ${week}, no track`,
  open: `Week ${week}, open until ${shortDay(lastDay)}`,
  ahead: `Week ${week}, still to come`,
})[status];

const trackPad = (track, live, onPlay) => el('button', {
  type: 'button',
  class: `pad level-${lengthLevel(track.seconds)}${live.length ? ' ringed' : ''}`,
  'data-slug': track.slug,
  'data-play': true,
  'data-tip': [
    track.title,
    `Week ${track.week}, ${shortDay(track.postedAt)}, ${clock(track.seconds)}`,
    ...live.map((set) => `Live at ${set.title}, ${shortDay(set.date)}`),
  ].join('\n'),
  onclick: () => onPlay(track),
}, String(track.week));

const livePad = (set, week, onWatch) => el('button', {
  type: 'button',
  class: `pad level-${lengthLevel(set.seconds)} ringed`,
  'aria-label': `Watch ${set.title}`,
  'data-tip': `${set.title}\nWeek ${week}, live on ${shortDay(set.date)}, ${clock(set.seconds)}`,
  onclick: () => onWatch(set),
}, String(week));

// One pad per week, 13 to a row, so each row is a quarter of the year. A week with both a track and a
// live set plays the track, unless the filter leaves only the live set.
export const renderGrid = (container, { tracks, live, isShown, now, onPlay, onWatch }) => {
  const quarters = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'].map((quarter, index) => {
    const label = el('span', { class: 'quarter' }, quarter);
    label.style.gridRow = index + 1;
    return label;
  });
  const pads = buildYear(tracks, live).map((entry) => {
    const items = [entry.track, ...entry.live].filter(Boolean);
    if (!items.length) {
      const status = weekStatus(entry, now);
      return el('span', { class: `pad ${status}`, 'data-tip': emptyWeekTip(entry, status) }, String(entry.week));
    }
    const item = items.find(isShown) ?? items[0];
    const pad = item.live ? livePad(item, entry.week, onWatch) : trackPad(item, entry.live, onPlay);
    pad.classList.toggle('dimmed', !isShown(item));
    return pad;
  });
  container.replaceChildren(...quarters, ...pads);
};

// One shared tooltip for every pad, shown on hover and on keyboard focus.
export const setUpTips = (container, tip) => {
  const hide = () => { tip.hidden = true; };
  const show = ({ target, pointerType }) => {
    const pad = target.closest('[data-tip]');
    if (!pad || pointerType === 'touch') return hide();
    const [title, ...details] = pad.dataset.tip.split('\n');
    tip.replaceChildren(el('strong', {}, title), ...details.map((detail) => el('span', {}, detail)));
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
