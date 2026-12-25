---
name: reverse-engineer-style
description: Reverse-engineer a reference video into a reusable editing style in styles/drafts/. Use when the user gives a local video and says "edita como este", "copia este estilo", "cómo está hecho" or "analiza este reel". Decomposes it with rea-video (cuts, transitions, how each shot was made, captions, sound), turns the measured numbers into a style, and checks a test render against them.
---

# Reverse-engineer a style

Input: a local file the user may study. A link is a request to download it to
`inbox/`: name the file and the source, and wait for the user's yes. A platform
download is recompressed; say so in the ledger. Borrow mechanisms; the script
and assets stay the creator's.

Output: `styles/drafts/<slug>/` with `SKILL.md`, `style.json`, `ledger.md` and
`analysis/` (git-ignored: it holds the creator's frames and audio).

Before you start, tell the user that the work runs on this machine at about
1 to 2 minutes per minute of video, plus your viewing passes, with no API call.

## Setup

The engine is [rea-video](https://github.com/JuneYaooo/rea-video)
(Apache-2.0), pinned in `scripts/lib/rea.mjs`. If `.venv-rea/` is missing, run
`npm run rea:install`. Call it as `REA`: `.venv-rea/Scripts/rea-video.exe` on
Windows, `.venv-rea/bin/rea-video` elsewhere. Its prompts are partly in
Chinese. Read them; answer in English.

## 1. Decompose (rea-video)

```sh
REA survey <video> -o styles/drafts/<slug>/analysis
REA decompose <video> -o styles/drafts/<slug>/analysis --no-vlm --no-asr --ocr-lang en --lang en
REA review styles/drafts/<slug>/analysis
REA apply-review styles/drafts/<slug>/analysis --by claude
npm run transcribe -- <video>
```

1. **Survey.** You are the viewer. Each run prints images, tasks and answer
   files. Look at every image, write the answer, and run the command again
   until it prints `done`. Mark a gap `unsure` only when you cannot tell; the
   tool then zooms in frame by frame. This pass catches crossfades and slides
   that the measured pass merges away.
2. **Decompose** cuts at the survey's cut points and measures transitions,
   captions (OCR), stems (voice, music, SFX), beats and the camera. `--no-asr`:
   rea's speech model has no Spanish; the kit's Whisper (`npm run transcribe`)
   gives the words.
3. **Review is required.** Fill `label_probs`, `evidence` and `description` for
   every shot in `review_answers.json`, from the pixels, before you look at the
   tool's guess. Without this pass, the tool labeled 89% of the kit's own phone
   footage as AI or 3D. Follow rea's `references/review.md` rules: hard
   evidence (24→30 duplicate frames, AIGC marks) outranks your impression.
4. **Read in layers.** `VIDEO.md` first, then `video/rhythm.md`,
   `video/packaging.md` and `video/sound.md` as each question needs them. Never
   read `breakdown.json` into the context.

## 2. Turn it into a style

```sh
npm run style-from-rea -- styles/drafts/<slug>/analysis --json styles/drafts/<slug>/analysis/measured.json
```

`measured.json` holds the numbers: pacing, the hook, transitions, captions,
sound, the method mix (`made`) and the cut list (`edl`). Copy them into
`style.json`; never retype a number by hand.

**Ledger.** One row per claim in `ledger.md`:
`| id | claim | evidence (file, timestamp) | observed / inferred / unknown |`.
A number from `measured.json` is observed. A reason it works is inferred. Apply
these limits, measured on the kit's own renders with known EDLs:

| Measure | How far to trust it |
| --- | --- |
| Cuts | F1 0.95, also after recompression. A white flash or a punch zoom can show as a cut: check every cut that sits on a flash. |
| Transitions | Without the survey, crossfades get merged into one shot. A blind survey raised cut F1 from 0.85 to 0.94; on a crossfade reel from 0.40 to 0.94. A flash or fog join can come out as two cuts 0.1 s apart: merge them. |
| Captions | 75–90% of lines read; onsets within about 60 ms. OCR drops accents and joins words: the text is a hint, not a quote. |
| SFX | A detected hit is real 97% of the time, but half the hits are missed. "No SFX here" is `unknown`, never observed. |
| How shots were made | Only after review: a blind review raised the share labeled right from 54% to 79% of the duration. Wireframe motion graphics stay "3D" when the tool's margin is wide, even if you say code render; write both options in the ledger. |

**Style SKILL.md.** Frontmatter: `name: style-<slug>`, and a `description` with
the triggers for when this style fits. Body: 8 to 15 one-sentence rules, each
ending with its ledger row id in brackets. A rule from an inferred row starts
with "Try".

**Remake route.** For each method in `made`, name the kit path that rebuilds
it: live action → `short-form-edit` on the user's footage; code render or
motion graphics → `hyperframes`; 3D render → `character-film`; screen capture
→ `website-to-hyperframes`; AI video → a paid generation, behind the cost gate.

## style.json

```json
{
  "slug": "", "name": "", "source": "inbox/<file>", "created": "yyyy-mm-dd",
  "status": "draft", "tested": false, "summary": "",
  "probe": { "duration_s": 0, "width": 0, "height": 0, "fps": 0 },
  "hook": { "first_cut_s": 0, "text_on_screen_s": 0, "spoken_hook": "" },
  "pacing": { "cuts": 0, "cuts_per_min": 0, "asl_s": 0, "cut_median_s": 0, "cut_p90_s": 0, "longest_hold_s": 0 },
  "transitions": [{ "kind": "cut", "count": 0 }],
  "captions": { "lines": 0, "words_per_line": 0, "line_s": 0, "position": "", "highlight": "", "font_feel": "" },
  "sound": { "music": true, "bpm": 0, "cuts_on_beat_ratio": 0, "sfx_hits": 0, "sfx_on_cuts": 0 },
  "made": { "live action": 0 },
  "remake": [{ "made": "live action", "route": "short-form-edit" }],
  "edl": [{ "t": 0, "kind": "cut" }],
  "unknowns": []
}
```

`spoken_hook`, `highlight` and `font_feel` come from your eyes and the
transcript; each one needs a ledger row.

## 3. Test, then keep or kill

Ask: **save as is, or make a lookalike to check it?**

- Save: `tested: false`. It stays a draft.
- Lookalike: a 3-second cut (10 on request) from any clip in `inbox/` or the
  current project, applying the hook and pacing rules. Draft-quality render,
  shown in the browser pane. Then measure it the same way and compare:

  ```sh
  REA decompose <render> -o <tmp>/lookalike --no-vlm --no-asr --no-survey --lang en
  npm run style-from-rea -- <tmp>/lookalike --compare styles/drafts/<slug>/style.json
  ```

  Each number that fails its tolerance is a rule the render did not follow.
  Fix the render or the rule, then ask **keep or kill**. Keep: `tested: true`.
  Kill: delete `styles/drafts/<slug>/` and say which rules failed.

Promotion to `styles/core/` is the user's step: `mv` the folder, then `git add` it (drafts are git-ignored).

## Do not

- Judge a shot by its look alone: a cartoon 3D look can be AI video or Blender.
- Count missing metadata as proof that a shot is not AI: platforms strip it.
- Count text inside a code-rendered picture as an overlay: it is the picture.
- Name a creator's real footage, photos or screenshots as "can be generated".
