# 1688 Ecommerce Image Localizer

Codex skill for turning 1688 product links into localized TikTok/e-commerce product image deliveries.

It helps an agent:

- Resolve 1688 product links, including `detail.1688.com/offer/...` and `qr.1688.com/s/...`.
- Download only product display images and product detail images.
- Save display images and detail images into separate folders.
- Research the target market's current e-commerce/TikTok visual style.
- Generate one localized image per source image using the source image as a strict reference.
- Preserve product identity while improving composition, lighting, background, text localization, and conversion appeal.
- Remove supplier watermarks, 1688 UI marks, and unrelated promo overlays when generating.
- Apply a transparent brand logo after generation without covering key product details.
- Deliver organized final folders and an optional ZIP package.

## Install

Give this GitHub link to another Codex agent:

```text
https://github.com/ClaudeCat-tech/1688-ecommerce-image-localizer
```

If the environment supports skill installation commands, run:

```bash
codex skills install https://github.com/ClaudeCat-tech/1688-ecommerce-image-localizer
```

If not, download or clone the repo into the agent's local skills directory:

```bash
git clone https://github.com/ClaudeCat-tech/1688-ecommerce-image-localizer ~/.codex/skills/1688-ecommerce-image-localizer
```

On Windows, the target is usually:

```text
C:\Users\<user>\.codex\skills\1688-ecommerce-image-localizer
```

## How To Call It

After installation, tell the agent:

```text
Use 1688-ecommerce-image-localizer to convert this 1688 product link into localized TikTok product images.
```

If the brief is incomplete, the skill instructs the agent to ask for:

1. 1688 product link(s)
2. Target conversion country/region
3. Desired image style, optional
4. Image size/aspect ratio, optional
5. Transparent brand logo PNG, optional

The agent should start once it has at least the product link and target market. Missing style defaults to premium TikTok Shop style. Missing ratio defaults to `1:1`. Missing logo means no logo is applied.

## Typical User Request

```text
Use 1688-ecommerce-image-localizer.
1688 link: https://detail.1688.com/offer/123456789.html
Target market: Malaysia
Style: premium feminine TikTok Shop
Ratio: 1:1
Logo: attached PNG
```

## Output Structure

Each product offer should be organized like this:

```text
project/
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

Final customer-facing files are in:

- `05_delivery/01_display`
- `05_delivery/02_detail`
- `05_delivery/delivery-summary.md`
- `06_archive/*_delivery.zip`, if packaged

## Helper Scripts

From the skill folder:

```bash
npm install
node scripts/1688-capture.mjs --url "<1688 link>" --project "<project dir>" --browser-fallback auto
node scripts/run-image2-batch.mjs --project "<project dir>" --market "Malaysia" --style "premium TikTok Shop" --ratio "1:1" --logo "<logo.png>"
node scripts/verify-delivery.mjs --project "<project dir>" --zip
```

`npm install` installs `sharp`, used for logo compositing and image smoke tests. Capture and prompt preparation use Node built-ins.

## Notes

- 1688 may show anti-bot pages. The capture script has a browser fallback so the agent can use an authenticated Chrome/Edge session.
- The generated images must use reference-image generation. Do not merely paste the product onto a new background.
- Product consistency is the main quality bar. Background, lighting, and localized sales presentation may change; the product itself should remain recognizably the same.
- The agent should inspect captured images and reject recommendation images, shop avatars, UI icons, ads, and unrelated page assets.
