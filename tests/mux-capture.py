"""Mux an instrumented CDP capture using recorded frame and audio start times.

Usage: python tests/mux-capture.py CAPTURE_DIR FFMPEG
Audio offset is only known for captures recording audioStartEpoch; never guess it.
"""
import json
import pathlib
import subprocess
import sys

directory = pathlib.Path(sys.argv[1]).resolve()
ffmpeg = sys.argv[2]
report = json.loads((directory / "report.json").read_text(encoding="utf-8"))
timestamps = json.loads((directory / "frames" / "timestamps.json").read_text(encoding="utf-8"))
audio_start = report.get("audioStartEpoch")
if audio_start is None:
    raise SystemExit("Audio start timestamp was not captured; exact synchronization cannot be established.")
if len(timestamps) < 2:
    raise SystemExit("At least two frame timestamps are required.")
paths = [directory / "frames" / f"f{i:05d}.jpg" for i in range(len(timestamps))]
if any(not p.is_file() for p in paths):
    raise SystemExit("One or more recorded frames are missing.")
frames = sorted(zip(timestamps, paths), key=lambda item: item[0])
if any(b[0] <= a[0] for a, b in zip(frames, frames[1:])):
    raise SystemExit("Duplicate frame timestamps require manual inspection.")
# The concat image reader uses millisecond time bases. Keep one frame per
# millisecond to avoid rounding two timestamps onto the same presentation time.
unique = []
for frame in frames:
    if unique and round((frame[0] - frames[0][0]) * 1000) == round((unique[-1][0] - frames[0][0]) * 1000):
        unique[-1] = frame
    else:
        unique.append(frame)
frames = unique
concat = directory / "frames.ffconcat"
with concat.open("w", encoding="utf-8", newline="\n") as f:
    f.write("ffconcat version 1.0\n")
    for i, (timestamp, image) in enumerate(frames):
        f.write("file '" + image.as_posix().replace("'", "'\\''") + "'\n")
        f.write("option framerate 1000\n")
        if i + 1 < len(frames):
            f.write(f"duration {frames[i+1][0] - timestamp:.6f}\n")
    f.write("file '" + frames[-1][1].as_posix().replace("'", "'\\''") + "'\noption framerate 1000\n")
offset = audio_start - frames[0][0]
if offset < 0:
    raise SystemExit(f"Unexpected audio start before first frame: {offset:.3f}s; inspect manually.")
subprocess.run([ffmpeg, "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(concat),
                "-itsoffset", f"{offset:.6f}", "-i", str(directory / "audio.webm"),
                "-fps_mode", "vfr", "-enc_time_base", "1:1000", "-video_track_timescale", "1000", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23",
                "-pix_fmt", "yuv420p", "-c:a", "aac", str(directory / "capture-synced.mp4")], check=True)
print(f"Muxed {len(frames)} of {len(paths)} timestamped frames; audio offset {offset:.3f}s.")
