// Reads WeeklyBeats pages. Pure functions: HTML in, plain data out.

import { normaliseLabels } from './catalogue.mjs';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december'];
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const decode = (text) => text
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole);

const toText = (html) => decode(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

const toLines = (html) => html
  .replace(/\s+/g, ' ')
  .split(/<br\s*\/?>|<\/?p[^>]*>/i)
  .map(toText)
  .filter(Boolean);

// WeeklyBeats prints times in GMT, e.g. "December 20, 2026 11:35 pm".
const toIsoDate = (text) => {
  const match = text.match(/(\w+) (\d+), (\d{4}) (\d+):(\d+) (am|pm)/i);
  if (!match) return null;
  const [, month, day, year, hour, minute, half] = match;
  const hours = (Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
  const time = Date.UTC(year, MONTHS.indexOf(month.toLowerCase()), day, hours, minute);
  return new Date(time).toISOString().replace('.000Z', 'Z');
};

export const parseProfile = (html, artist) => {
  const links = html.matchAll(new RegExp(`/${artist}/music/([a-z0-9-]+)"`, 'g'));
  return [...new Set([...links].map(([, slug]) => slug))];
};

export const parseTrackPage = (html, slug) => {
  const find = (what, pattern) => {
    const match = html.match(pattern);
    if (!match) throw new Error(`${slug}: could not find the ${what}. Has the WeeklyBeats page layout changed?`);
    return match;
  };

  const title = toText(find('title', /id="item_content_block">\s*<h3>(.*?)<\/h3>/s)[1]);
  const postedAt = toIsoDate(find('posting date', /id="item_user">.*?<\/a> on ([^<]+)</s)[1]);
  const [audioUrl, week] = find('audio file', /https:\/\/weeklybeats\.s3\.amazonaws\.com\/music\/\d+\/[\w-]+_(\d+)_[^"?]+\.mp3/);
  const description = toLines(find('description', /id="item_description">(.*?)<div id="item_license"/s)[1]);
  const tags = [...html.matchAll(/class="form_popular_tags">([^<]*)</g)]
    .map(([, tag]) => decode(tag))
    .filter((tag) => !/^week \d+ \d{4}$/.test(tag));

  return { slug, title, week: Number(week), postedAt, labels: normaliseLabels(tags), description, audioUrl };
};
