# lyricut

A skill for Claude Code and Codex that makes short, beat-synced, lyric-driven video edits, rendered locally from your own clips and song.

## Install

Needs macOS, Node, ffmpeg, Google Chrome, [uv](https://docs.astral.sh/uv/) and the Xcode command line tools. The installer checks for them.

```bash
gh repo clone mario-lindev/lyricut ~/lyricut
~/lyricut/install.sh
```

That installs it for Claude Code and Codex. For just one, use `install.sh claude` or `install.sh codex`. Both link to the same folder, so keep it where it is.

- Update: `git -C ~/lyricut pull && ~/lyricut/install.sh`
- Uninstall: `rm ~/.claude/skills/lyricut ~/.agents/skills/lyricut` (removes the links), then delete `~/lyricut`

## Use

Give it your clips, the song file and the handle to sign with.

- Claude Code: `/lyricut`
- Codex: `$lyricut`. Codex runs commands in a sandbox, so approve it when it asks to run the renderer.

## What's inside

- `SKILL.md`: the workflow the agent follows
- `references/`: the seven reference edits, frame sheets, style guide and engine docs
- `engine/`: the renderer (three.js in headless Chrome, plus subject cutouts with Apple Vision)
- `scripts/analyze.py`: clip sheets and song timing
- `install.sh`, `agents/openai.yaml`: installer and Codex display info
- `examples/demo-edit.js`: a sample edit; its footage and song are not included

The videos and frames in `references/` belong to their original creators and are here only as private style references. Remove them before making this repository public.
