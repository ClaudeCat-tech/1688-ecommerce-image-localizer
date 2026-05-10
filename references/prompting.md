# Reference Generation Prompting

The generation prompt must treat each downloaded 1688 image as the strict product identity reference.

## Core Constraints

Always include:

- Preserve exact product identity: category, silhouette, material, color relationship, count, attachments, texture, pattern, and any product-native labels.
- Product must be prominent and suitable for a TikTok Shop listing.
- Regenerate the commercial scene; do not simply paste the product over a background.
- Remove supplier watermark, 1688 marks, unrelated Chinese promo overlays, and web UI elements.
- Localize sales text to the target market if the source image contains editable promotional text.
- Keep aspect ratio requested by the user.

## When Identity Drifts

Tighten the prompt:

```text
The product in the output must match the reference image one-for-one. Do not invent new colors,
new materials, new shapes, new accessories, new product counts, new text, or a different phone/model fit.
Only improve lighting, composition, background, and localized sales presentation.
```

## When Product Is Too Small

Add:

```text
Make the product fill 70-85% of the canvas for display images and keep details readable for detail images.
Use supporting props only at the margins.
```

## When Text Is Wrong

Add:

```text
If source text is a supplier watermark or platform mark, remove it. If source text is a product benefit
or feature label, translate it naturally for the target market and keep it short, mobile-readable, and
commercially appropriate.
```
