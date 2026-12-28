import { clock, el, icon } from './dom.js';

// Plays one track at a time. getNeighbour(track, step) decides what comes next, and playsOn() whether it does so by itself.
export const createPlayer = ({ getNeighbour, playsOn, onChange, onTime, onProblem }) => {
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

  const pause = () => audio.pause();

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
    const chosen = playsOn() && getNeighbour(track, 1);
    if (chosen) play(chosen);
  });
  audio.addEventListener('error', () => track && onProblem(track));

  return {
    play, pause, toggle, move, seek,
    // Loudness is not heard evenly, so squaring the level makes the slider feel even.
    setVolume(level) { audio.volume = level ** 2; },
    get track() { return track; },
    get playing() { return Boolean(track) && !audio.paused; },
    get seconds() { return audio.currentTime; },
  };
};

// iPhones and iPads only allow their own volume buttons to change the volume.
const canSetVolume = () => {
  const audio = new Audio();
  audio.volume = 0.5;
  return audio.volume === 0.5;
};

// Returns a function that makes a volume control. However many there are, they all show the same level.
export const createVolumeControls = (volume, onLevel) => {
  if (!canSetVolume()) return () => null;
  let views = [];
  const update = () => {
    onLevel(volume.level);
    views.forEach(({ show }) => show());
  };
  onLevel(volume.level);
  return () => {
    const view = createVolumeView(volume, update);
    views = [...views.filter(({ node }) => node.isConnected), view];
    return view.node;
  };
};

const createVolumeView = (volume, update) => {
  const slider = el('input', {
    type: 'range', min: 0, max: 100, step: 1, 'aria-label': 'Volume',
    oninput: () => { volume.set(Number(slider.value) / 100); update(); },
  });
  const mute = el('button', { type: 'button', onclick: () => { volume.toggleMute(); update(); } }, icon('sound'), icon('muted'));
  const show = () => {
    const percent = Math.round(volume.level * 100);
    slider.value = percent;
    slider.setAttribute('aria-valuetext', `${percent}%`);
    mute.classList.toggle('is-muted', percent === 0);
    mute.setAttribute('aria-label', percent === 0 ? 'Unmute' : 'Mute');
  };
  show();
  return { node: el('div', { class: 'volume' }, mute, slider), show };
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
