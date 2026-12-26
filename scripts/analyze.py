# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["numpy", "librosa", "faster-whisper"]
# ///
"""Prepare material for an edit.

  uv run analyze.py song SONG [--start 12 --dur 20] [-o timing.json]
      beats, hits and word-level lyric timing for the chosen section
      (times in the output are relative to --start, i.e. edit time)
  uv run analyze.py clips CLIP... [-o sheets/]
      a timestamped contact sheet per clip, for choosing in-points
"""
import argparse, json, os, subprocess

import numpy as np


def load(p, start, dur, sr):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(start)] + (["-t", str(dur)] if dur else []) + \
          ["-i", p, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()


def song(a):
    import librosa
    y = load(a.file, a.start, a.dur, 22050)
    tempo, beats = librosa.beat.beat_track(y=y, sr=22050, units="time")
    env = librosa.onset.onset_strength(y=y, sr=22050)
    on = librosa.onset.onset_detect(onset_envelope=env, sr=22050, units="frames", delta=0.15)
    times = librosa.frames_to_time(on, sr=22050)
    strong = sorted(sorted(zip(env[on], times), reverse=True)[:max(4, int(len(y) / 22050))], key=lambda x: x[1])
    words = []
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel(a.model, compute_type="int8")
        segs, _ = model.transcribe(load(a.file, a.start, a.dur, 16000), word_timestamps=True)
        words = [[w.word.strip(), round(w.start, 2), round(w.end, 2)] for s in segs for w in s.words]
    except Exception as e:
        print("lyric timing failed:", e)
    out = {"start": a.start, "duration": round(len(y) / 22050, 2),
           "tempo": round(float(np.atleast_1d(tempo)[0])),
           "beats": [round(float(b), 2) for b in beats],
           "strong_hits": [round(float(t), 2) for _, t in strong],
           "onsets": [round(float(t), 2) for t in times], "words": words}
    json.dump(out, open(a.out or "timing.json", "w"))
    print(f"tempo {out['tempo']}  duration {out['duration']}s")
    print("beats:", out["beats"])
    print("strong hits:", out["strong_hits"])
    print("words:", " ".join(f"{w}@{s}" for w, s, _ in words) or "(none)")


def clips(a):
    d = a.out or "sheets"
    os.makedirs(d, exist_ok=True)
    for i, f in enumerate(a.files):
        info = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                               "stream=width,height:format=duration", "-of", "json", f],
                              capture_output=True, text=True, check=True).stdout
        j = json.loads(info)
        dur = float(j["format"].get("duration") or 0)
        w, h = j["streams"][0]["width"], j["streams"][0]["height"]
        step = max(dur / 30, 1 / 15)
        name = f"{d}/{i:02d}-{os.path.splitext(os.path.basename(f))[0][:30]}.jpg"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f, "-vf",
                        f"fps=1/{step},scale=320:-2,tile=5x6:padding=4:color=red", "-frames:v", "1", name], check=True)
        print(f"{name}: {w}x{h} {dur:.1f}s - tiles read left-to-right, one every {step:.2f}s starting at ~0s")


p = argparse.ArgumentParser()
sub = p.add_subparsers(dest="cmd", required=True)
s = sub.add_parser("song")
s.add_argument("file")
s.add_argument("--start", type=float, default=0)
s.add_argument("--dur", type=float, default=0)
s.add_argument("--model", default="small")
s.add_argument("-o", "--out")
s.set_defaults(fn=song)
c = sub.add_parser("clips")
c.add_argument("files", nargs="+")
c.add_argument("-o", "--out")
c.set_defaults(fn=clips)
a = p.parse_args()
a.fn(a)
