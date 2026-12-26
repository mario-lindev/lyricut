# /lyricut

A Claude Code skill that makes short, beat-synced, lyric-driven video edits, rendered locally from your own clips and song.

## Install

Needs macOS, Node, ffmpeg, Google Chrome, [uv](https://docs.astral.sh/uv/) and the Xcode command line tools (for `swiftc`).

```bash
gh repo clone mario-lindev/lyricut ~/.claude/skills/lyricut
cd ~/.claude/skills/lyricut/engine
npm install
swiftc -O matte.swift -o matte
```

## Use

In Claude Code, type `/lyricut` and give it your clips, the song file and the handle to sign with.

## What's inside

- `SKILL.md`: the workflow Claude follows
- `references/`: the seven reference edits, frame sheets, style guide and engine docs
- `engine/`: the renderer (three.js in headless Chrome, plus subject cutouts with Apple Vision)
- `scripts/analyze.py`: clip sheets and song timing
- `examples/demo-edit.js`: a sample edit; its footage and song are not included

The videos and frames in `references/` belong to their original creators and are here only as private style references. Remove them before making this repository public.
