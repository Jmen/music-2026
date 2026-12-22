import { clock, el, formatDate, icon } from './dom.js';
import { canEdit, createEditor, hasDraft } from './editor.js';

const withLinks = (text) => text.split(/(https?:\/\/\S+)/).map((part, index) => (
  index % 2 ? el('a', { href: part }, part.replace(/^https?:\/\/(www\.)?/, '')) : part));

const neighbourLink = (track, direction) => track && el('a', { class: direction, href: `#/${track.slug}` },
  el('span', {}, `Week ${track.week}`), track.title);

export const renderTrackPage = (container, {
  track, tracks, scrubber, editing, onToggle, onLabel, onEdit, onSaved, onCancel,
}) => {
  const position = tracks.indexOf(track);
  const next = tracks[position + 1];
  const showEditor = canEdit && (editing || hasDraft(track.slug));

  const words = () => el('div', { class: 'words' },
    track.description.length
      ? track.description.map((paragraph) => el('p', {}, withLinks(paragraph)))
      : el('p', { class: 'hint' }, 'No description.'),
    el('div', { class: 'labels' }, track.labels.map((label) => el('button', {
      type: 'button', class: 'label', onclick: () => onLabel(label),
    }, label))),
    canEdit ? el('button', { type: 'button', class: 'secondary', onclick: onEdit }, 'Edit description and labels') : null);

  container.replaceChildren(
    el('a', { class: 'back', href: '#/' }, 'All tracks'),
    el('header', {},
      el('h1', { tabindex: '-1' }, track.title),
      el('p', { class: 'facts' },
        el('span', {}, `Week ${track.week}`),
        el('time', { datetime: track.postedAt }, formatDate(track.postedAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
        el('span', {}, clock(track.seconds)))),
    el('div', { class: 'deck' },
      el('button', {
        type: 'button', class: 'pad play-toggle', 'data-slug': track.slug, 'data-play': true, onclick: () => onToggle(track),
      }, icon('play'), icon('pause')),
      scrubber),
    showEditor
      ? createEditor(track, {
        allLabels: [...new Set(tracks.flatMap(({ labels }) => labels))].sort(), next, onSaved, onCancel,
      })
      : words(),
    el('nav', { class: 'neighbours', 'aria-label': 'Other tracks' },
      neighbourLink(tracks[position - 1], 'earlier'), neighbourLink(next, 'later')),
  );
};
