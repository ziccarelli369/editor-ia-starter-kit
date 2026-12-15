---
name: layout-check
description: Advisory layout check for a vertical (9:16) video: flags where the eyes, on-screen text and images sit against a screen template and the platform buttons. It flags, it never blocks; a flag with a written reason is an accepted exception. Use before a draft render, when reviewing a frame or cover, or when the user asks whether the layout is right.
---

# Layout check

A rule of thumb, not a gate. Each rule gives OK or FLAG. A FLAG is a heads-up:
fix it, or keep it and write the reason. The script never fails a video, and
`deliver` does not read it.

Source: a creator reel on screen placement ("everything has a space on screen").
The numbers are measured from its 1080x1920 overlays: `references/template.md`.

## The template

| Zone | Where (share of the frame) | Rule |
| --- | --- | --- |
| Eye line | 30-40 % height | The speaker's eyes sit here, not near the top |
| Text band | 50-60 % height | Captions and titles sit here, under the face; never low on the frame |
| Image slots | upper: 12-22 % height; lower: 60-77 % height; both 27-73 % width | B-roll, screenshots and logos go in one of the two slots |
| Outer margin | top 11 %, sides 14 % | Nothing important here |
| Buttons | right 14 %, below 47 % height | Like, comment and share cover it |
| Description | bottom 17 % | The caption and the account name cover it |

## Rules

| Rule | FLAG when |
| --- | --- |
| `eye-line` | the eyes are outside 30-40 % height |
| `text-low` | a text box ends below 70 % height |
| `text-band` | a text box is centred outside 50-60 % height (2 % slack) |
| `image-slot` | an image is outside both image slots (2 % slack) |
| `edge` | any element enters the outer margin |
| `buttons` | any element overlaps the button rail |
| `description` | any element reaches the bottom 17 % |
| `platform` | with `--platform`: any element is outside the safe area in `platforms.json` |

## When a flag is fine

Write the reason in `exception` and keep the layout. Typical reasons:

- A full-frame B-roll shot or a transition: it covers the frame on purpose.
- A wide shot or a two-person shot: the eye line moves.
- A deliberate hook graphic that is on screen for less than a second.
- A cover frame: the feed grid crops it, so the buttons do not cover it.

Never accept an exception for text that carries the message in the
description zone: the platform hides it.

## How to run

Describe the frame in a small JSON file. Boxes are `[x, y, width, height]` in pixels.
For the eyes, give `y` only. Read the numbers from a still, the composition or Studio.

```json
{
  "width": 1080, "height": 1920,
  "elements": [
    { "id": "speaker", "kind": "eyes", "y": 660 },
    { "id": "caption", "kind": "text", "box": [140, 1000, 800, 110] },
    { "id": "screenshot", "kind": "image", "box": [300, 1170, 480, 300] },
    { "id": "logo", "kind": "image", "box": [940, 1300, 120, 120], "exception": "1 s brand sting" }
  ]
}
```

```
node scripts/layout-check.mjs layout.json [--platform instagram] [--frame <still|video> --at <s>] --out check.png
```

It prints one line per element (OK, FLAG or EXCEPTION) and a total.
`--out` draws the template and every element on the frame, or on a grey
frame without `--frame`: green is OK, red is FLAG, orange is EXCEPTION.
Show that image to the user with the flags.

## Two layers, and where they disagree

The template comes from one creator. `platforms.json` holds the platform safe
areas from the ads specs. They do not agree on the bottom: the reel's lower image
slot ends at 1483 px, but the Instagram safe area stops at 1250 px. Run with
`--platform` for a paid ad or a text-heavy frame. Without it, the reel's template applies.
