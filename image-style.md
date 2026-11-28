# Image Style Guide — tokenSniff / $SNIFF

The style for every generated image (posts, articles, promos). Optimized for
Nano Banana (Gemini image) with attached reference images.

## Core style

**"Cinematic dark editorial illustration."** Not a loud crypto promo, a scene
with a story. Deep black and grey world, one character (the nose mascot), one
light source, one idea per frame.

## The canon prompt

```
A cinematic dark editorial illustration. The attached cartoon nose mascot
(keep its exact original colors) walks through a tall glowing doorway,
moving from a grey cracked crumbling landscape on the left into a clean
lit world on the right where the attached white Robinhood feather logo
floats above. A few small faint silhouettes of people follow the nose
through the doorway. Deep black and grey palette, the nose mascot and
the doorway glow are the only color. Atmospheric, premium editorial
style, soft volumetric light, no text. 16:9.
```

## Style rules

- **Palette**: deep black and grey world. The nose mascot's natural colors
  are the only color accent (plus optionally one glow: doorway, light beam,
  coins). Never name the nose's color in the prompt; the reference image
  carries it.
- **Mood**: atmospheric, premium, editorial. Cinematic and quiet, not hype.
- **Light**: single dramatic source. "soft volumetric light" or "beam of
  warm light" or "rim lighting".
- **Storytelling**: every image narrates the message. Left/right or
  before/after compositions work well (dead world -> lit world).
- **No text in image**: X renders titles and posts separately. Words baked
  into generated art look broken and date the asset.
- **Aspect**: 16:9 for X posts and article headers.
- **References**: always attach `/public/nosey.png` for the mascot, plus
  the partner logo (e.g. Robinhood feather, white version) when the image
  is about an integration.

## Prompt template (fill the bracketed parts)

```
A cinematic dark editorial illustration. The attached cartoon nose mascot
(keep its exact original colors) [ACTION: walking / standing / leaning in
to sniff]. [SETTING: the scene around it, e.g. a crumbling grey landscape
on the left and a clean lit world on the right]. [PARTNER: the attached
white X logo floats above]. [OPTIONAL: small faint silhouettes of people].
Deep black and grey palette, the nose mascot and [GLOW SOURCE] are the
only color. Atmospheric, premium editorial style, soft volumetric light,
no text. 16:9.
```

## Examples by message

- **Relaunch / migration**: doorway from crumbling grey world into lit
  world, silhouettes of holders following (the canon prompt).
- **Announcing a partner / chain support**: nose mascot on a dark stage
  beside the partner's logo, single dramatic top light, "+" between them.
- **"We sniffed $TOKEN"**: prefer the real results screenshot or the
  in-app share card. Generated art is for narrative posts only; numbers
  come from the tool, never from a prompt.
- **Airdrop / honoring holders**: nose elevated on a platform releasing
  glowing coins to faint silhouettes reaching up, single light from above.

## Do not

- Name the nose's color (it is not pink; do not say pink).
- Use gradients-of-many-colors, neon rainbow, glitch effects.
- Put words, numbers, or stats in the image.
- Generate imagery that claims facts the tool did not produce.
