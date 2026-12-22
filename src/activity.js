// WeeklyBeats 2026 began on Monday 29 December 2025, GMT.
const START = Date.UTC(2025, 11, 29);
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
export const WEEKS = 52;

const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

export const buildYear = (tracks) => {
  const byWeek = new Map(tracks.map((track) => [track.week, track]));
  return Array.from({ length: WEEKS }, (_, index) => {
    const track = byWeek.get(index + 1) ?? null;
    const days = Array.from({ length: 7 }, (_, day) => {
      const date = isoDay(START + index * WEEK + day * DAY);
      return { date, track: track?.postedAt?.startsWith(date) ? track : null };
    });
    return { week: index + 1, track, days };
  });
};

export const weekStatus = ({ week, track }, now) => {
  if (track) return 'done';
  const starts = START + (week - 1) * WEEK;
  if (now < starts) return 'ahead';
  return now < starts + WEEK ? 'open' : 'missed';
};

export const longestStreak = (tracks) => {
  const weeks = tracks.map(({ week }) => week).sort((a, b) => a - b);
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

export const monthLabels = (year) => {
  const monthOf = (date) => new Date(date).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  // Week 1 starts in December but belongs to January.
  const months = year.map(({ week, days }) => ({ week, month: monthOf(week === 1 ? days[6].date : days[0].date) }));
  return months.filter(({ month }, index) => month !== months[index - 1]?.month);
};
