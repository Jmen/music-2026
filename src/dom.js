// el('button', { class: 'pad', onclick }, 'text', child) builds an element. Text is always escaped.
export const el = (name, attributes = {}, ...children) => {
  const node = document.createElement(name);
  Object.entries(attributes).forEach(([key, value]) => {
    if (value === null || value === undefined || value === false) return;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  });
  node.append(...children.flat().filter((child) => child !== null && child !== undefined));
  return node;
};

const ICONS = {
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M6 5h4.5v14H6zM13.5 5H18v14h-4.5z',
  next: 'M5 5v14l10-7zM16 5h3v14h-3z',
  previous: 'M19 5v14L9 12zM5 5h3v14H5z',
  expand: 'M4 4h6v2.5H6.5V10H4zM14 4h6v6h-2.5V6.5H14zM4 14h2.5v3.5H10V20H4zM17.5 14H20v6h-6v-2.5h3.5z',
  shrink: 'M7.5 4H10v6H4V7.5h3.5zM14 4h2.5v3.5H20V10h-6zM4 14h6v6H7.5v-3.5H4zM14 14h6v2.5h-3.5V20H14z',
  graphs: 'M4 20v-8h4v8zM10 20V4h4v16zM16 20v-11h4v11z',
  crown: 'M3 7.5l4.6 3.7L12 4.5l4.4 6.7L21 7.5 19.4 19H4.6z',
  sound: 'M3 9v6h4l5 4V5L7 9zM15 8.2l-1.1 1.1a3.8 3.8 0 0 1 0 5.4l1.1 1.1a5.4 5.4 0 0 0 0-7.6zM17.6 5.6l-1.1 1.1a7.5 7.5 0 0 1 0 10.6l1.1 1.1a9 9 0 0 0 0-12.8z',
  muted: 'M3 9v6h4l5 4V5L7 9zM14.6 9.8l1.2-1.2 2.2 2.2 2.2-2.2 1.2 1.2-2.2 2.2 2.2 2.2-1.2 1.2-2.2-2.2-2.2 2.2-1.2-1.2 2.2-2.2z',
};

export const icon = (name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
};

export const clock = (seconds) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

export const longClock = (seconds) => {
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export const formatDate = (date, options) => new Date(date).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
