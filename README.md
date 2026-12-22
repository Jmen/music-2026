# Weekly Beats 2026

A year of tracks by J_men, made for [WeeklyBeats](https://weeklybeats.com/j_men): one playable grid of the year, a playlist you can order and filter, and a page for each track.

It is a plain static site with no build step and nothing to install. You need Node 20 or later, plus `ffmpeg` for adding tracks.

## Run it

```bash
npm run dev
```

Then open http://localhost:3020.

## Edit descriptions and labels

Run the site, open a track, and choose **Edit description and labels**. **Save and edit next** takes you through the tracks in week order.

Edits are saved to `data/tracks.json`, which you can also edit by hand. The edit button only appears when the site runs on your own machine, never on the published site.

A label becomes a filter on the home page once two or more tracks share it.

## Add new tracks

Upload the track to WeeklyBeats, then run:

```bash
npm run sync
```

This downloads new audio, measures its length, draws its waveform and adds it to `data/tracks.json`. Your existing titles, descriptions and labels are never overwritten. If you replace the audio for a track on WeeklyBeats, `sync` picks up the new file.

## Test it

```bash
npm test
```

All music © J_men. All rights reserved.
