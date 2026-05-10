# File Structure

Use one root per client job:

```text
client-job/
  shared/
    logo/
    market-style/
  offer-<offerId-or-slug>/
    01_input/
    02_source/
    03_style_brief/
    04_generated/
    05_delivery/
    06_archive/
    07_logs/
```

For a single link, the offer folder can be the project root.

## Naming

- Source display images: `01_display.jpg`, `02_display.jpg`
- Source detail images: `01_detail.jpg`, `02_detail.jpg`
- Generated raw images: `01_display_generated.png`, `01_detail_generated.png`
- Final logo outputs: `01_display_final.png`, `01_detail_final.png`

Keep `source-manifest.json` as the truth for original URLs, local paths, kind, and download status.

## Manual Replacements

If capture misses a product image, manually add it to the correct source folder and add a manifest entry with `"method": "manual"`. If a captured image is unrelated, move it to `07_logs/rejected/` instead of deleting it during review.

## Packaging

The final delivery is:

- `05_delivery/01_display`
- `05_delivery/02_detail`
- `05_delivery/delivery-summary.md`
- Optional ZIP in `06_archive`

Do not include raw 1688 source images in the customer ZIP unless the user requests it.
