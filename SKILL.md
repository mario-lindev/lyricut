---
name: lyricut
description: Make a short, beat-synced, lyric-driven video edit (basketball/music TikTok edits - words typing on with the song, every lyric illustrated literally, whip-blur and flash transitions, fake app screens, collage cards, cut-out stickers), rendered locally from the user's own clips and song. Use whenever the user types /lyricut or $lyricut, asks for a lyricut edit, or wants a player edit, hype edit, sports edit, lyric edit or fan edit cut to a song "like those", even if they don't name the style.
---

# Lyricut edit

The style in one line: **the video acts out the song.** Every lyric line gets its own visual idea, the words land on the syllables, and no look lasts more than about two seconds.

## 1. Look at the references first, every time

The seven original edits are in `references/edits/`, with timestamped-order frame sheets in `references/sheets/`. Before planning anything, open and look at (Claude Code: Read; Codex: view_image) the sheets for the three primary edits:

- `sheets/shai-01..03.jpg`
- `sheets/kyrie-01..03.jpg`
- `sheets/curry-01..02.jpg`

These three define the style. Skim the four `other-*` sheets afterwards for extra ideas (lyric cards, paper collage, film grain, handwritten name), but when they disagree with the primary three, follow the primary three. Then read `references/style-guide.md`. Written rules drift toward generic "TikTok edit"; the frames are what keep the output looking right.

The sheets carry the original creator's watermark, name card and end screen. Those are their identity, not part of the style: sign with the user's handle, or leave it unsigned.

## 2. Get the material

Needed: a song (file) and footage (clips and/or photos) of the subject. Ask only for what is missing, plus the handle to sign with if unknown. Use the user's files; don't substitute invented footage. If they have no song file, say so and ask, since everything is timed to it.

Check what the material really holds before planning. If it shows more than one player, or is much shorter than the edit (under about half), or some files are only title cards or end screens, ask which player and whether they have more. If nobody can answer, pick the subject with the most usable footage, shorten the edit rather than freeze-framing to fill it (10 s of good material beats 17 s of repeats), and report what you left out.

## 3. Analyze

Work in a project folder next to the user's material (not inside this skill). `SKILL` below is this skill's folder.

```bash
uv run SKILL/scripts/analyze.py clips clip1.mp4 clip2.mp4 -o sheets
uv run SKILL/scripts/analyze.py song song.mp3 --start 42 --dur 18 -o timing.json
```

Read every clip sheet and note, per clip, which moments show what (drive, dunk, celebration, face, crowd). Pick the song section with the most quotable lines, 15-28 s.

Speech recognition mishears sung and rapped words. Treat its **timings** as good and its **spelling** as a draft: ask the user for the exact lines if anything looks off.

## 4. Storyboard from the lyrics

Before writing `edit.js`, write a table: time range, lyric, picture, look, transition. For each line ask "what would literally show this?" The reference edits did this: "dollar" brings in a banknote with the player's face, "dime" a coin, "I'm a dog" a dog-filter meme on a pin board, "sign" a highlighted word in a fake post, "suspensions" a black-and-white ball hanging in the air, "lesson in mishap prevention" a dictionary definition card. This literal wit is what separates the style from a generic montage, so find at least three such moments. Stickers and props the user doesn't have can be drawn with PIL or sourced by the user.

Show the table to the user if they are there to react; otherwise go on.

## 5. Build the edit

The renderer in `engine/` is a small 3D compositor: layers and letters live in 3D space, a real camera moves through them, and every frame averages 14-64 in-between moments, which gives true motion blur. Read `references/engine.md` and `examples/demo-edit.js`, then write `edit.js` in the project folder.

First use on a machine: if `engine/node_modules` or `engine/matte` is missing, run `npm ci` and `swiftc -O matte.swift -o matte` in `engine/` (`install.sh` does both, and lists what the machine needs).

Rendering launches Google Chrome, and the first `analyze.py` run downloads Python packages and a speech model. In a sandboxed session (Codex by default) these can be blocked: ask for permission to run those commands outside the sandbox rather than working around it.

```bash
node SKILL/engine/render.mjs edit.js --still 2.4 -o check.png
node SKILL/engine/render.mjs edit.js --strip 2.1 -o strip.png     # 12 consecutive frames
node SKILL/engine/render.mjs edit.js -o edit.mp4
```

The kit covers the recurring moments. When a lyric needs something else (a definition card, a ticket, a game screen), build it from the same parts: `draw()` a dense, realistic picture at 2x, put it in a group, tilt it, and move the camera. Extend in the project's `edit.js`, not in the engine.

## 6. Judge it in motion, at full size

Contact-sheet thumbnails hide exactly what makes an edit look amateur, so they are not enough. For every transition, word hit and screen move, make a `--strip` and look at it next to the same kind of moment from a primary reference:

```bash
ffmpeg -ss 0.75 -i SKILL/references/edits/curry.mp4 -vf "scale=480:-1,tile=4x3" -frames:v 1 ref.jpg
```

What separates the references from a cheap copy:

- **Nothing stops dead or moves at constant speed.** Moves leave slowly, cross fast, and settle over 8-12 frames. The picture keeps drifting after it lands. A camera that slides, stops, then slides again looks like a slideshow; use one continuous path.
- **Speed smears.** Fast frames are streaked along the direction of travel, and a new shot resolves out of lens blur.
- **Hits are big for one or two frames.** A word fills the frame, then snaps down; the player flashes white on that frame.
- **Depth.** Words sit behind the player, cards cast shadows, screens tilt and turn.
- **Screens look real.** Navigation, icons, side columns, small print. An empty dark rectangle with one line of text reads as fake.
- **Clips stay inside one shot.** Check that `in` + (duration x speed) doesn't run over a cut or flash in the source.

Also check for text over faces, words cut off by the frame, cropped heads, and watermarks in the user's footage colliding with yours. Fix and re-strip until the strips hold up side by side.

Deliver `edit.mp4` and say what's in it, what you substituted, and which lyrics you were unsure of.
