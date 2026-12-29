import { el } from './dom.js';

// Editing is only offered on your own machine: the published site has nowhere to save to.
export const canEdit = ['localhost', '127.0.0.1'].includes(window.location.hostname);

const drafts = new Map();
export const hasDraft = (slug) => drafts.has(slug);

const save = async (slug, edit) => {
  const response = await fetch(`api/tracks/${slug}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(edit),
  }).catch(() => { throw new Error('The local site has stopped running. Start it again, then save.'); });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
};

export const createEditor = (track, { allLabels, onSaved, onCancel, next }) => {
  const draft = drafts.get(track.slug) ?? {
    labels: track.labels, description: track.description.join('\n\n'), typed: '', favourite: Boolean(track.favourite),
  };
  let labels = [...draft.labels];

  const description = el('textarea', { id: 'edit-description', rows: 6, oninput: () => keepDraft() });
  description.value = draft.description;
  const newLabel = el('input', {
    id: 'edit-label', type: 'text', autocomplete: 'off', maxlength: 40, value: draft.typed, oninput: () => keepDraft(),
    onkeydown: (event) => {
      if (event.key !== 'Enter' && event.key !== ',') return;
      event.preventDefault();
      addTyped();
    },
  });
  const favourite = el('input', { type: 'checkbox', onchange: () => keepDraft() });
  favourite.checked = draft.favourite;
  const current = el('div', { class: 'labels' });
  const others = el('div', { class: 'labels' });
  const status = el('p', { class: 'edit-status', role: 'status' });

  const keepDraft = () => {
    drafts.set(track.slug, { labels, description: description.value, typed: newLabel.value, favourite: favourite.checked });
    status.textContent = 'Not saved yet';
  };
  const setLabels = (changed) => {
    labels = [...new Set(changed)].sort();
    keepDraft();
    showLabels();
  };
  const addTyped = () => {
    const typed = newLabel.value.split(',').map((label) => label.trim().toLowerCase()).filter(Boolean);
    newLabel.value = '';
    if (typed.length) setLabels([...labels, ...typed]);
  };
  const showLabels = () => {
    current.replaceChildren(...(labels.length ? labels.map((label) => el('button', {
      type: 'button', class: 'label on', 'aria-label': `Remove ${label}`,
      onclick: () => setLabels(labels.filter((other) => other !== label)),
    }, label, el('span', { 'aria-hidden': 'true' }, '×'))) : [el('p', { class: 'hint' }, 'No labels yet')]));
    others.replaceChildren(...allLabels.filter((label) => !labels.includes(label)).map((label) => el('button', {
      type: 'button', class: 'label', 'aria-label': `Add ${label}`,
      onclick: () => setLabels([...labels, label]),
    }, label, el('span', { 'aria-hidden': 'true' }, '+'))));
  };

  const submit = async (then) => {
    addTyped();
    try {
      const saved = await save(track.slug, { labels, description: description.value, favourite: favourite.checked });
      drafts.delete(track.slug);
      onSaved(saved, then);
    } catch (error) {
      status.textContent = `Not saved. ${error.message}`;
    }
  };

  showLabels();
  if (hasDraft(track.slug)) status.textContent = 'Not saved yet';

  return el('form', {
    class: 'editor',
    onsubmit: (event) => { event.preventDefault(); submit(); },
  },
  el('div', {}, el('label', { for: 'edit-description' }, 'Description'), description),
  el('label', { class: 'tick' }, favourite, 'One of my favourites'),
  el('div', {}, el('h2', {}, 'Labels'), current),
  el('div', {}, el('h2', {}, 'Add a label you already use'), others),
  el('div', {},
    el('label', { for: 'edit-label' }, 'Add a new label'),
    el('div', { class: 'row' }, newLabel, el('button', { type: 'button', class: 'secondary', onclick: addTyped }, 'Add'))),
  el('div', { class: 'row' },
    el('button', { type: 'submit', class: 'primary' }, 'Save'),
    next && el('button', { type: 'button', class: 'secondary', onclick: () => submit(next) }, 'Save and edit next'),
    el('button', { type: 'button', class: 'quiet', onclick: () => { drafts.delete(track.slug); onCancel(); } }, 'Cancel'),
    status));
};
