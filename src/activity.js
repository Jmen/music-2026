// WeeklyBeats 2026 began on Monday 29 December 2025, GMT.
const START = Date.UTC(2025, 11, 29);
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
export const WEEKS = 52;

// Tracks know their WeeklyBeats week. Live sets only have a date.
const weekOf = ({ week, date }) => week ?? Math.floor((Date.parse(date) - START) / WEEK) + 1;

export const activeWeeks = (items) => [...new Set(items.map(weekOf))].sort((a, b) => a - b);

export const buildYear = (tracks, live = []) => {
  const byWeek = new Map(tracks.map((track) => [track.week, track]));
  return Array.from({ length: WEEKS }, (_, index) => ({
    week: index + 1,
    track: byWeek.get(index + 1) ?? null,
    live: live.filter((set) => weekOf(set) === index + 1),
    lastDay: new Date(START + (index + 1) * WEEK - DAY).toISOString().slice(0, 10),
  }));
};

export const weekStatus = ({ week, track }, now) => {
  if (track) return 'done';
  const starts = START + (week - 1) * WEEK;
  if (now < starts) return 'ahead';
  return now < starts + WEEK ? 'open' : 'missed';
};

export const longestStreak = (items) => {
  const weeks = activeWeeks(items);
  let best = null;
  let from = null;
  weeks.forEach((week, index) => {
    if (week !== weeks[index - 1] + 1) from = week;
    if (!best || week - from + 1 > best.weeks) best = { weeks: week - from + 1, from, to: week };
  });
  return best;
};

// Under 2 minutes, 2 to 3, 3 to 4, and 4 or more.
export const lengthLevel = (seconds) => Math.min(4, Math.max(1, Math.floor(seconds / 60)));
