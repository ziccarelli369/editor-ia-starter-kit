# Template source and measurements

Source: an Instagram reel by Robert McKeaveney, caption "Everything has a space on screen"
(`instagram.com/reel/Dg6x99WzwX5`, 23.5 s, 1080x1920). Watched and measured 2026-12-15.
The reel is not stored in the kit.

What it says, in order:

1. Eye line: not near the top of the frame; lower, about one third down.
2. Text: not low on the frame; just under the face.
3. Images: not at the edges; in a box above the head or a box over the chest.
4. Nothing on the right side or at the bottom: the buttons and the description cover them.
5. The template gives every visual its own space, so the video looks more professional.

## Measured overlays (pixels on 1080x1920)

| Overlay | Pixels | Share | How measured |
| --- | --- | --- | --- |
| Bad eye line (red) | y 416 | 22 % | frame at 1.0 s, by eye |
| Good eye band (green) | y 620-716 | 32-37 % | frame at 16 s, by eye (semi-transparent) |
| Text band (yellow) | y 980-1116 | 51-58 % | frame at 16 s, by eye |
| Upper image slot | x 286-793, y 224-415 | 27-73 %, 12-22 % | frame at 16 s, colour threshold |
| Lower image slot | x 286-793, y 1156-1483 | 27-73 %, 60-77 % | frame at 16 s, colour threshold |
| Side keep-out (red) | x < 153, x > 928 | 14 % each side | frame at 9.8 s, colour threshold |
| Top keep-out (red) | y < 210 | 11 % | frame at 9.8 s, by eye |
| Bottom keep-out (red) | y > 1600 | bottom 17 % | frame at 12.8 s, colour threshold |
| Button rail (red) | x > 928, y > 900 | right 14 %, below 47 % | frame at 12.8 s, by eye |

The script widens the eye band to 30-40 % and the text band to 50-60 %, because the
reel's bands are hand-drawn and a little different from frame to frame.

## Not confirmed

- The reel gives no reason for its numbers. They are one creator's rule of thumb.
- The reel's bottom keep-out (320 px) is smaller than the Instagram safe area in
  `platforms.json` (670 px), and its button rail (150 px) is narrower than the 230 px
  there. `--platform` applies the stricter values.
