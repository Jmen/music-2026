import { clock, el, formatDate, icon } from './dom.js';
import { canEdit, createEditor, hasDraft } from './editor.js';
import { watchUrl } from './video.js';

const withLinks = (text) => text.split(/(https?:\/\/\S+)/).map((part, index) => (
  index % 2 ? el('a', { href: part }, part.replace(/^https?:\/\/(www\.)?/, '')) : part));

const kind = (item) => (item.live ? 'Live' : `Week ${item.week}`);

const facts = (item) => {
  const date = item.date ?? item.postedAt;
  return el('p', { class: 'facts' },
    el('span', {}, kind(item)),
    el('time', { datetime: date }, formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
    el('span', {}, clock(item.seconds)),
    item.youtube ? el('a', { href: watchUrl(item) }, 'Watch on YouTube') : null);
};

const neighbourLink = (item, direction) => item && el('a', { class: direction, href: `#/${item.slug}` },
  el('span', {}, kind(item)), item.title);

// The page for a track or a live set. `media` is its player or video, `settings` what to choose at the top,
// and `side` what goes under the words, or beside everything on a wide screen. `getPlace` gives what comes before and after
// it in the list on screen, and the name of the filter if there is one.
export const renderTrackPage = (container, { item, items, getPlace, media, settings, side, editing, onChoose, onClear, onSaved }) => {
  const way = el('div', { class: 'way' });
  const neighbours = el('nav', { class: 'neighbours', 'aria-label': 'Other tracks' });
  const showPlace = () => {
    const { filter, position, count, previous, next } = getPlace();
    const place = position ? `${position} of ${count}` : String(count);
    way.replaceChildren(
      el('a', { class: 'back', href: '#/' }, filter ? 'Tracks' : 'All tracks'),
      ...(filter ? [el('button', {
        type: 'button', class: 'label', title: 'Turn the filter off',
        onclick: () => {
          onClear();
          showPlace();
          way.querySelector('a').focus();
        },
      }, ...filter, el('span', {}, place), el('span', { class: 'off', 'aria-hidden': 'true' }, '×'), el('span', { class: 'unseen' }, 'Turn the filter off'))] : []),
    );
    neighbours.replaceChildren(...[neighbourLink(previous, 'earlier'), neighbourLink(next, 'later')].filter(Boolean));
  };
  showPlace();

  const words = ({ description, labels, favourite }) => el('div', { class: 'words' },
    description.map((paragraph) => el('p', {}, withLinks(paragraph))),
    canEdit && !description.length ? el('p', { class: 'hint' }, 'No description yet.') : null,
    el('div', { class: 'labels' },
      favourite ? el('button', { type: 'button', class: 'label', onclick: () => onChoose({ favourites: true }) }, icon('crown'), 'favourite') : null,
      ...labels.map((label) => el('button', { type: 'button', class: 'label', onclick: () => onChoose({ label }) }, label))),
    canEdit ? el('button', { type: 'button', class: 'secondary', onclick: () => edit() }, 'Edit description and labels') : null);

  const editor = () => createEditor(item, {
    allLabels: [...new Set(items.flatMap(({ labels }) => labels))].sort(),
    next: getPlace().next,
    onSaved: (saved, then) => {
      item = { ...item, ...saved };
      onSaved(item, then);
      showPlace();
      if (!then) show(words(item));
    },
    onCancel: () => show(words(item)),
  });

  // Swaps only the words, so that a video keeps playing while they are edited.
  let shown = canEdit && (editing || hasDraft(item.slug)) ? editor() : words(item);
  const show = (node) => {
    shown.replaceWith(node);
    shown = node;
  };
  const edit = () => {
    show(editor());
    shown.querySelector('textarea').focus();
  };

  container.replaceChildren(
    el('div', { class: 'bar' }, way, el('div', { class: 'settings' }, settings)),
    el('header', {}, el('h1', { tabindex: '-1' }, item.title), facts(item)),
    media,
    shown,
    ...(side ? [side] : []),
    neighbours,
  );
};
