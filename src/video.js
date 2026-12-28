import { el, icon } from './dom.js';

const withSettings = (address, settings) => {
  const url = new URL(address);
  Object.entries(settings).forEach(([key, value]) => value !== undefined && url.searchParams.set(key, value));
  return url.href;
};

export const embedUrl = ({ youtube, startsAt, endsAt }) => withSettings(
  `https://www.youtube-nocookie.com/embed/${youtube}`,
  { autoplay: 1, playsinline: 1, rel: 0, start: startsAt, end: endsAt },
);

export const watchUrl = ({ youtube, startsAt }) => withSettings(
  'https://www.youtube.com/watch',
  { v: youtube, t: startsAt && `${startsAt}s` },
);

// Shows a still picture, if there is one, until someone presses play. Nothing comes from YouTube before then.
export const createVideo = (set, { onStart }) => {
  const node = el('div', { class: 'video' });

  const ownVideo = () => {
    const video = el('video', { src: set.video, poster: set.still, controls: true, playsinline: true, onplay: onStart });
    video.play().catch(() => {}); // If the browser refuses to start it, its own play button is still there.
    return video;
  };
  const youtubeVideo = () => el('iframe', {
    src: embedUrl(set), title: `${set.title} on YouTube`, allowfullscreen: true,
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin',
  });

  const start = () => {
    onStart();
    node.replaceChildren(set.video ? ownVideo() : youtubeVideo());
  };
  const showStill = () => node.replaceChildren(el('button', { type: 'button', 'aria-label': `Watch ${set.title}`, onclick: start },
    set.still ? el('img', { src: set.still, alt: '' }) : el('span', { class: 'from' }, 'Plays from YouTube'),
    el('span', { class: 'pad play-toggle' }, icon('play'))));

  // A page cannot tell when YouTube's own play button is pressed, so stopping goes back to the still.
  const stop = () => {
    const video = node.querySelector('video');
    if (video) video.pause();
    else if (node.querySelector('iframe')) showStill();
  };

  showStill();
  return { node, start, stop };
};
