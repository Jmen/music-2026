import { buildYear, lengthLevel, monthLabels, weekStatus } from './activity.js';
import { clock, el, formatDate } from './dom.js';

const shortDay = (date) => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' });

const emptyWeekTip = ({ week, days }, status) => ({
  missed: `Week ${week}, no track`,
  open: `Week ${week}, open until ${shortDay(days[6].date)}`,
  ahead: `Week ${week}, still to come`,
})[status];

const litPad = (track, content, style, onPlay) => el('button', {
  type: 'button',
  class: `pad level-${lengthLevel(track.seconds)}`,
  'data-slug': track.slug,
  'data-play': true,
  'data-tip': `${track.title}\nWeek ${track.week}, ${shortDay(track.postedAt)}, ${clock(track.seconds)}`,
  style,
  onclick: () => onPlay(track),
}, content);

const daysGrid = (year, now, onPlay) => [
  ...monthLabels(year).map(({ week, month }) => el('span', { class: 'month', style: `grid-column:${week + 1}` }, month)),
  ...['Mon', 'Wed', 'Fri', 'Sun'].map((day, index) => el('span', { class: 'weekday', style: `grid-row:${index * 2 + 2}` }, day)),
  ...year.flatMap(({ week, days }) => days.map(({ date, track }, index) => {
    const style = `grid-column:${week + 1};grid-row:${index + 2}`;
    if (track) return litPad(track, null, style, onPlay);
    const isToday = date === now.toISOString().slice(0, 10);
    return el('span', {
      class: `pad${isToday ? ' open' : ''}`,
      style,
      'data-tip': isToday ? `Today, ${shortDay(date)}` : `No track, ${shortDay(date)}`,
    });
  })),
];

const weeksGrid = (year, now, onPlay) => [
  ...['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'].map((quarter, index) => (
    el('span', { class: 'quarter', style: `grid-row:${index + 1}` }, quarter))),
  ...year.map((entry) => {
    const { week, track } = entry;
    if (track) return litPad(track, String(week), null, onPlay);
    const status = weekStatus(entry, now);
    return el('span', { class: `pad ${status}`, 'data-tip': emptyWeekTip(entry, status) }, String(week));
  }),
];

export const renderGrid = (container, { tracks, view, now, onPlay }) => {
  const year = buildYear(tracks);
  container.className = view;
  container.replaceChildren(...(view === 'days' ? daysGrid : weeksGrid)(year, now, onPlay));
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
