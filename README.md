# Weekly Beats 2026

A year of tracks by J_men, made for [WeeklyBeats](https://weeklybeats.com/j_men): one playable grid of the year, a playlist you can order and filter, and a page for each track and live set.

**Live site:** https://jmen.github.io/music-2026/

It is a plain static site with no build step and nothing to install. You need Node 20 or later, plus `ffmpeg` for adding tracks.

## Run it

```bash
npm run dev
```

Then open http://localhost:3020.

## Edit descriptions and labels

Run the site, open a track, and choose **Edit description and labels**. **Save and edit next** takes you through the tracks in the order they are listed, keeping to the filter if one is on. Tick **One of my favourites** to give a track a crown and add it to the Favourites filter.

Edits are saved to `data/tracks.json`, which you can also edit by hand. The edit button only appears when the site runs on your own machine, never on the published site.

A label becomes a filter on the home page once two or more tracks share it.

## Choose the visuals

Each track page has a visual that follows the music. A track's labels decide which one, using the list in `data/visuals.json`:

| Visual | What it looks like | Used for |
| --- | --- | --- |
| `fog` | A light moving behind mist | `ambient` |
| `ribbons` | Silk ribbons that swell with the bass and voice, billow on the kick and shimmer on the snare | `liquid` |
| `wobble` | One heavy pad, bent by the bass | `dubstep` |
| `slices` | A sliced record, whole when little is going on and further apart as more does | `jungle` |
| `ridges` | The tune as a range of peaks, travelling into the distance | `melodic` |
| `nerves` | A web of nerves that kicks fire outwards through and snares fire inwards | `neuro` |
| `orbits` | A solar system, each orbit glowing with its own part of the sound | `minimal` |
| `pressure` | A field of dots, squeezed in the build and thrown open by the drop | `dancefloor` |
| `tunnel` | A racer in a tunnel that glows with the bass, flying over pads that light up with each kick and snare | `dnb` |
| `pads` | The year's 52 pads, lit like a Launchpad | everything else |

The first line that matches a track wins, which is why `liquid` comes before `dnb`. If you rename a label, rename it there too.

To try a visual on any track while the site runs on your own machine, add its name to the address: http://localhost:3020/?try=nerves#/go-fast. It stays on until you take it out again.

To change how a visual looks, edit its file in `src/visuals/`. Keep big areas from flashing more than three times a second, which can trigger seizures: let light fade slowly, and keep the brightest parts small.

## Compare tracks

Each track page has graphs of its sound: a spectrogram, its spectrum, and its stereo width, and its loudness in LUFS (EBU R 128, over the whole track). The yellow lines are the average of the fullest 30% of the track. **Compare with** puts them beside the rest of the year, or beside a reference by someone else and its spectrogram.

Every track is measured against its own level, so quiet and loud mixes compare fairly on tone and width.

Stereo width is the level of the sides (left minus right) as a percentage of the middle (left plus right), in four bands: 30–120 Hz, 120–500 Hz, 0.5–4 kHz and 4–16 kHz. 0% is mono, 50% is sides 6 dB quieter than the middle, and 100% is sides as loud as the middle or louder.

To add a reference from a track that you have on this computer:

```bash
npm run reference -- "/path/to/their track.aiff"
```

This saves its artist, title and average sound in `data/references.json`, and its spectrogram in `data/references/`, and never the audio. Both are part of the site, so everyone can see them. To remove one, delete its line and its file.

## Add new tracks

Upload the track to WeeklyBeats, then run:

```bash
npm run sync
```

This downloads new audio, measures its length, waveform, movement (its drums, loudness and notes, for the visuals) and sound (its spectrum, stereo width and loudness, for the graphs), and adds it to `data/tracks.json`. Your existing titles, descriptions and labels are never overwritten. If you replace the audio for a track on WeeklyBeats, `sync` picks up the new file.

## Use your own export

To use a different version of a track from the one on WeeklyBeats, put it in `audio/` in place of the old file, then run `npm run sync` to measure it again. It stays until you next replace that track on WeeklyBeats.

To rename a track, change its `title` in `data/tracks.json`. To change its address too, change its `slug`, and add `"weeklybeats"` with the old one, so that `sync` still knows which track it is. If you rename the file, change `audio` to match.

## Add a live set

Live sets are listed in `data/live.json`. Copy an entry and change its details. Each one needs either:

- `youtube`: the video's ID, with `startsAt` and `endsAt` in seconds if your set is part of a longer video
- `video`: a file in `video/`

Add a `still`, a picture in `video/` that is yours to use, to show before it plays. Without one, a plain panel is shown.

GitHub refuses files over 100 MB, so make a smaller copy of a phone video first. Keep the original in `originals/`, which is never uploaded:

```bash
ffmpeg -i originals/my-set.mp4 -map_metadata -1 -vf scale=1280:-2 -c:v libx264 -b:v 1050k -maxrate 2200k -bufsize 4400k -c:a aac -b:a 192k -movflags +faststart video/my-set.mp4
```

That suits a set of about 10 minutes. For a longer one, lower `1050k`, or put it on YouTube.

## Test it

```bash
npm test
```

All music © J_men. All rights reserved.
