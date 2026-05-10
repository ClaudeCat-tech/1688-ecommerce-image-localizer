---
name: 1688-ecommerce-image-localizer
description: Turn 1688 product links into localized TikTok/e-commerce product image deliveries. Use when a user provides 1688 offer links and needs product display images plus detail images downloaded, organized, researched for a target market, regenerated from reference images with strong product consistency, watermark cleanup, localized text, brand logo placement, and final delivery folders or ZIPs.
---

# 1688 Ecommerce Image Localizer

Use this skill to run the v4 workflow: the user gives 1688 product link(s), target market, style, aspect ratio, and optional brand logo; Codex captures only product images, researches market aesthetics, uses each source image as a strict image-generation reference, applies the logo after generation, and delivers organized output folders.

## Required Inputs

Ask only for missing inputs that affect the job:

- 1688 product link(s): required. Accept `detail.1688.com/offer/...html` and `qr.1688.com/s/...`.
- Target market country/region: required unless user says use default; default to Malaysia for Southeast Asia.
- Template/style: optional; default to "premium TikTok Shop product photography".
- Aspect ratio/size: optional; default to `1:1`, 1024 or 1080 square.
- Brand logo: optional transparent PNG preferred. Save it to `01_input/logo/`.

If several links share one logo/style, create one project folder and one subfolder per offer.

## Intake Questions

When the user has not provided a complete brief, guide them with these questions before starting. Keep the questions short and accept defaults when the user does not care.

```text
Please send these details. I will start once the required fields are complete:
1. 1688 product link(s): one or more links are fine.
2. Target conversion country/region: for example Malaysia, Thailand, United States.
3. Desired image style: optional. If blank, I will use premium TikTok Shop style.
4. Image size/aspect ratio: optional. If blank, I will use 1:1.
5. Brand logo: optional transparent PNG. If absent, I will generate without a logo.
```

Ask in the user's language when possible.
Start immediately when the user supplies at least the link and target market. Use defaults for style, ratio, and logo if absent. Do not repeatedly ask for optional inputs after the user says to proceed.

## Folder Contract

For every offer, create this structure. Keep it intact so another agent can inspect the job quickly.

```text
<project>/
  01_input/
    request.json
    logo/
  02_source/
    01_display/
    02_detail/
    source-manifest.json
  03_style_brief/
    style-brief.md
  04_generated/
    01_display/
    02_detail/
  05_delivery/
    01_display/
    02_detail/
    delivery-summary.md
  06_archive/
  07_logs/
```

See `references/file-structure.md` if the job has multiple links, variants, or manual replacements.

## Workflow

1. Create the project folder and store user inputs in `01_input/request.json`.
2. Run `scripts/1688-capture.mjs` to resolve the offer, download only product display/detail images, and write `02_source/source-manifest.json`.
3. If 1688 blocks direct capture, use the same script's browser fallback. Open the authenticated browser, let the user log in if needed, then rerun with `--from-browser`.
4. Inspect `02_source/01_display` and `02_source/02_detail`. Delete only clearly unrelated page assets, recommendation images, shop avatars, UI icons, or ads. Do not delete genuine product detail images just because they contain Chinese text.
5. Research the target market's current e-commerce/TikTok visual taste. Write `03_style_brief/style-brief.md`. Read `references/market-research.md` for the required brief fields.
6. Generate outputs with `scripts/run-image2-batch.mjs`. The script invokes Codex/image generation with each source image attached as a reference. It must generate, not just paste the product onto a new background.
7. For visible text: translate/localize supplier text into the target market language when it is part of the sales image. Remove supplier watermarks, unrelated Chinese promo overlays, and platform marks. Preserve product labels that are truly part of the product.
8. Apply the user logo after generation with `scripts/apply-logo.mjs` or the built-in call in `run-image2-batch.mjs`. Place it at a clean margin, usually top-left or top-right, small enough not to cover product details.
9. Run `scripts/verify-delivery.mjs`. Fix any count mismatch, missing logo, wrong folder placement, or output that is visually too close to the raw source.
10. Deliver `05_delivery/01_display`, `05_delivery/02_detail`, and a ZIP under `06_archive` when packaging is requested.

## Script Quick Start

From the skill folder:

```powershell
npm install
node .\scripts\1688-capture.mjs --url "<1688 link>" --project "<offer project dir>" --browser-fallback auto
node .\scripts\run-image2-batch.mjs --project "<offer project dir>" --market "Malaysia" --style "premium feminine TikTok Shop" --ratio "1:1" --logo "<logo.png>"
node .\scripts\verify-delivery.mjs --project "<offer project dir>" --zip
```

`npm install` is only needed for logo compositing and image metadata validation through `sharp`. Capture and prompt generation use Node built-ins.

## Quality Bar

Pass all checks before telling the user the task is done:

- Source capture includes product display images and product detail images in separate folders.
- Every source image has one corresponding localized generated image unless the user approves a smaller curated set.
- The generated product remains recognizably the same product: same category, structure, color relationship, material, design elements, and major text/product marks.
- Product subject is prominent. Avoid tiny products inside decorative scenes.
- Output is not a simple background replacement or original-image collage.
- Supplier watermarks, 1688 UI marks, and unrelated Chinese promo marks are gone.
- Brand logo is applied consistently and does not cover product details.
- Delivery summary records link, market, style, ratio, source counts, output counts, logo path, and known caveats.

## When To Read References

- Read `references/market-research.md` before writing a market aesthetic brief.
- Read `references/prompting.md` when image identity is drifting, text is wrong, products are too small, or generated images look like background-only edits.
- Read `references/file-structure.md` when handling multiple links, shared logos, manual replacements, or final packaging.
