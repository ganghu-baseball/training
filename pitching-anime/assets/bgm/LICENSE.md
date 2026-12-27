# Background music

Both tracks are by Kevin MacLeod (incompetech.com), licensed under
[Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).
The files here are unmodified copies (fetched through the `zuizui46/gbm` mirror on GitHub, checksums verified
against its index). In the videos they are looped, cross-faded and lowered under the narration.

Credit lines (must appear in the video description wherever the videos are published):

- "Rainbows" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/
- "Voice Over Under" Kevin MacLeod (incompetech.com) — Licensed under Creative Commons: By Attribution 4.0 — https://creativecommons.org/licenses/by/4.0/

The audio files themselves are not stored in this repository (`*.mp3` is ignored). Fetch them with
`python3 tools/fetch_bgm.py`, which downloads each track listed in `tracks.json` and checks its SHA-256.
Without them the mixer falls back to its synthesized bed.
