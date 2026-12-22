import { clock, el } from './dom.js';

// Plays one track at a time. getNeighbour(track, step) decides what comes next.
export const createPlayer = ({ getNeighbour, onChange, onTime, onProblem }) => {
  const audio = new Audio();
  let track = null;

  const start = () => audio.play().catch((error) => {
    if (error.name !== 'AbortError') onProblem(track);
  });

  const play = (chosen, from = 0) => {
    if (chosen.slug !== track?.slug) {
      track = chosen;
      audio.src = track.audio;
      // Safari ignores a starting point set before the track's details have loaded.
      if (from) audio.addEventListener('loadedmetadata', () => { audio.currentTime = from; }, { once: true });
      describe();
    }
    start();
    onChange();
  };

  const toggle = (chosen = track) => {
    if (!chosen) return;
    if (chosen.slug === track?.slug && !audio.paused) audio.pause();
    else play(chosen);
  };

  const move = (step) => {
    if (step < 0 && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const chosen = track && getNeighbour(track, step);
    if (chosen) play(chosen);
  };

  const seek = (chosen, seconds) => {
    if (chosen.slug === track?.slug) {
      audio.currentTime = seconds;
      onTime();
    } else {
      play(chosen, seconds);
    }
  };

  // Shows the track on phone lock screens and headphone controls.
  const describe = () => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: 'J_men', album: 'Weekly Beats 2026' });
  };
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => move(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => move(1));
  }

  audio.addEventListener('play', () => onChange());
  audio.addEventListener('pause', () => onChange());
  audio.addEventListener('timeupdate', () => onTime());
  audio.addEventListener('ended', () => {
    const chosen = getNeighbour(track, 1);
    if (chosen) play(chosen);
  });
  audio.addEventListener('error', () => track && onProblem(track));

  return {
    play, toggle, move, seek,
    get track() { return track; },
    get playing() { return Boolean(track) && !audio.paused; },
    get seconds() { return audio.currentTime; },
  };
};

const bars = (values) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${values.length * 3} 100`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', values.map((value, index) => {
    const height = Math.max(3, value);
    return `M${index * 3} ${(100 - height) / 2}h2v${height}h-2z`;
  }).join(''));
  svg.append(path);
  return svg;
};

// A waveform you can drag or use arrow keys on.
export const createScrubber = (track, waveform, onSeek) => {
  const slider = el('input', {
    type: 'range', min: 0, max: track.seconds, step: 1, value: 0,
    'aria-label': `Position in ${track.title}`,
    oninput: () => onSeek(track, Number(slider.value)),
  });
  const played = el('div', { class: 'played' }, bars(waveform));
  const node = el('div', { class: 'scrubber', 'data-scrubber': track.slug }, bars(waveform), played, slider);
  const update = (seconds) => {
    slider.value = seconds;
    slider.setAttribute('aria-valuetext', `${clock(seconds)} of ${clock(track.seconds)}`);
    node.style.setProperty('--played', `${Math.min(100, (seconds / track.seconds) * 100)}%`);
  };
  update(0);
  return { node, update };
};
