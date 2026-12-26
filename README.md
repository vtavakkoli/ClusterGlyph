<div align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="ClusterGlyph logo" />

# ClusterGlyph

**Local raster-to-SVG vectorization with editable shapes and optional experimental text recovery.**

[![Live Demo](https://img.shields.io/badge/live-GitHub%20Pages-b8ff5a?style=flat-square&labelColor=111318)](https://vtavakkoli.github.io/ClusterGlyph/)
[![Tests](https://img.shields.io/github/actions/workflow/status/vtavakkoli/ClusterGlyph/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/vtavakkoli/ClusterGlyph/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-66e7ff?style=flat-square&labelColor=111318)](LICENSE)
![OCR](https://img.shields.io/badge/OCR-experimental%20%C2%B7%20opt--in-ffd296?style=flat-square&labelColor=111318)

[**Open the vectorizer**](https://vtavakkoli.github.io/ClusterGlyph/) · [Report a bug](https://github.com/vtavakkoli/ClusterGlyph/issues) · [Request a feature](https://github.com/vtavakkoli/ClusterGlyph/issues)

</div>

---

ClusterGlyph converts PNG, JPG, WebP, and other browser-readable raster images into editable SVG. By default, the entire image, including lettering, is segmented in perceptual color space and traced into editable polygons, circles, and ellipses.

Download the result as **SVG or PNG**, including all current edits. PNG supports 1×, 2×, and 4× the original image dimensions. **Transparent** is the default output background; **Original** and **Custom color** are available for both formats.

**Text detection is experimental and off by default.** Enable **Optional text recovery → Enable text detection** before vectorizing to try recovering text lines or individual words as native SVG `<text>` objects. Recognition, fonts, and placement are estimates and should be reviewed before exporting. The language selector is available only while text detection is enabled.

> **Privacy by design:** raster pixels are processed in the browser and are not uploaded to a ClusterGlyph backend. The default geometry workflow makes no OCR downloads. Tesseract.js and language assets are requested from their configured CDN sources only when you run vectorization with experimental text detection enabled.

## What makes it different

| Capability | ClusterGlyph approach |
|---|---|
| Experimental text recovery | Optional Tesseract.js OCR exports words or grouped lines as native SVG `<text>` |
| Experimental text styling | Matches rendered font fingerprints and estimates weight, size, spacing and baseline angle |
| Color reduction | Deterministic CIE Lab k-means with **1–32** initial clusters and optional hierarchical merging |
| Object separation | Each **spatially connected component** becomes an independent SVG object |
| Editable output | Stable IDs such as `object-001` and `text-001` |
| Geometry cleanup | Collinear cleanup + Ramer–Douglas–Peucker simplification |
| Primitive recovery | Round regions can become native circles or rotated ellipses |
| In-browser editing | Multi-select, recolor, merge shapes, rotate text and ellipses, or add, move and delete vertices |
| PNG export | Rasterizes the edited SVG at 1×, 2×, or 4× original size with the selected background |
| Background | Transparent by default; retain the original or choose a custom color without re-vectorizing |
| Edge cleanup | Small-region color merging, protected thin contours, optional curve smoothing, and tiny shared-edge overlaps |
| Privacy | Raster image processing stays client-side |
| Deployment | Static GitHub Pages application; no backend or API key required |

## Pipeline

```text
PNG / raster
    → perceptual color clusters
    → connected components
    → contour tracing
    → point simplification
    → circle / ellipse recovery
    → editable vector geometry
    → SVG export

Optional, experimental branch (only when enabled):
    raster → Tesseract.js → text masking + editable <text>
    masked raster → geometry tracing → combined SVG
```

The web UI shows the same process in one horizontal flow:

**PNG → Clusters → Contours → Shapes → SVG**

## Live demo

**https://vtavakkoli.github.io/ClusterGlyph/**

No account, backend, API key, or frontend build step is required.

## Best suited for

ClusterGlyph works especially well with:

- logos and marks
- icons with labels
- diagrams
- screenshots with flat backgrounds
- flat illustrations
- UI graphics
- maps and schematic graphics
- raster images with a limited number of dominant colors

Photographs can also be vectorized, but high cluster counts and fine tracing settings can produce much larger SVG files. OCR works best on clear, reasonably high-contrast text.

## Controls

| Setting | Purpose |
|---|---|
| **Color clusters** | Initial target of 1–32 Lab color groups. Cleanup may reduce the final count |
| **Processing resolution** | Long edge used for tracing and optional OCR; default 1600px, maximum 2400px; smaller images are not enlarged |
| **Polygon simplification** | RDP epsilon; higher values reduce more vertices |
| **Minimum region** | Merges small connected regions into neighboring colors instead of deleting pixels; 1 retains every region |
| **Smooth traced edges** | Rounds short raster steps and shallow curve segments with quadratic curves while retaining strong corners |
| **Clean color speckles** | Removes isolated, low-contrast color labels while retaining contrasting thin lines |
| **Preserve black & white** | On by default; normalizes almost-neutral colors close to black or white to pure endpoints. Turn off to retain subtle gray shading |
| **Close tiny gaps between colors** | Adds small same-color overlaps to reduce antialiasing seams between neighboring regions |
| **Fit cubic Bézier curves** | Under Advanced tracing, fit cubic segments to simplified contours in place of quadratic smoothing |
| **Estimate anti-aliased edges** | Estimate subpixel coverage from color and alpha blends before clustering. Leave off for pixel art or intentional one-pixel lines |
| **Hierarchical color merging** | Increase the threshold to combine increasingly distant palette colors. Zero keeps the initial palette |
| **Removal tolerance** | Set the allowed Lab distance from the dominant border fill. Vectorize again to apply a changed threshold |
| **Output background** | Transparent, Original, or Custom color; applies immediately to both exports |
| **PNG size** | 1×, 2×, or 4× original dimensions, independent of processing resolution |
| **Round-shape tolerance** | Controls circle/ellipse fitting strictness |
| **Detect circles & tilted ellipses** | Enables native SVG primitive recovery |
| **Enable text detection — Experimental** | Off by default; runs Tesseract.js on demand and restores detected words as SVG `<text>` elements |
| **Text language** | English, German, or English + German; disabled until text detection is enabled |
| **Group words into lines** | Keep related words in a single text object. Disable for independent word editing |
| **Text angle** | Enter the clockwise source angle from −180° to 180° for OCR, including vertical labels at ±90° |
| **Installed font catalog** | Supply a comma-separated list of up to 24 local font families or leave empty for the built-in catalog |
| **Precision** | Decimal precision used in exported coordinates |

## Preview and editing

Use **Original** to inspect the input, **Compare** to move the raster/SVG divider, or **SVG · edit** to see and edit the entire vector image. Both layers fit the same preview area, including when the source raster is small or downscaled.

Click a shape or use the object selector. A palette swatch selects the first visible object in its cluster.

- **Select several objects** with Shift-click, or enable **Add to selection** and tap shapes or pick them in the selector. Recolor and delete apply to the whole selection.
- **Merge shapes** combines foreground shapes or background shapes into one editable compound path with the first selected shape’s ID, paint and stacking position. Round primitives become editable point rings. Nonzero winding keeps overlapping fills and interior holes. Internal edges remain editable. Text and mixed foreground/background selections cannot be merged.
- **Vertices** works on one polygon or compound path at a time. Choose **Insert midpoint** and tap a blue marker, then **Move** to drag that point. **Delete** removes a selected vertex, keeping at least three points per ring. Curves refit after edits.
- **Rotation** changes the angle of a selected ellipse or text line in degrees. **Reset edits** restores the conversion result.

**Download PNG** renders the current export SVG, so selection outlines, vertex handles, the checkerboard, and the original raster comparison are not included. PNG starts with transparency and uses the chosen output background. Exports above 32 megapixels or 16,384px on either edge are rejected with a request to use a smaller scale.

Artwork in the preview and exported SVG opts out of automatic dark-mode and forced-color rewriting. PNG rendering uses an sRGB offscreen canvas when supported, with a DOM canvas fallback. Each PNG export checks white, black, blue, and red swatches through the same renderer. If a browser still changes these pixels, export stops with instructions to disable forced dark mode for web pages; SVG remains available. Some Samsung Internet settings can override a website's color-scheme declaration.

Background removal requires a dominant color covering at least 20% of the full border and removes only matching regions connected to the image border. It works for colored backgrounds as well as white. Enclosed white icons, lettering, and panels remain intact. This is a border-based estimate rather than semantic object segmentation; use **Original** for images whose foreground touches most of the border. Switching output modes does not require another conversion.

For diagrams and small lettering, use a resolution near the source size rather than 600px. Keep **Smooth traced edges** and **Close tiny gaps between colors** enabled for cleaner lines. Turn them off for pixel-art boundaries. Color clustering produces a reduced palette, so gradients remain an approximation.

Conversion locks the input and settings until it finishes so files and results cannot overlap. Image-decoding and worker errors restore the controls for retry. If experimental OCR cannot run, tracing continues on the unmasked raster and the completion message explicitly reports geometry-only output.

## Experimental text recovery

When explicitly enabled, ClusterGlyph performs OCR before graphic tracing. Confident words are analyzed to recover:

- text content
- bounding-box position
- foreground color
- approximate font size
- approximate font weight
- closest match from the built-in family list or a custom catalog of installed fonts
- baseline rotation, word grouping and letter spacing

Detected text pixels are selectively suppressed from the graphic tracing raster so letters are less likely to appear twice as both polygons and native text.

### Fonts, spacing and rotation

For example, enter `Georgia, Verdana, DejaVu Sans` to narrow the search. ClusterGlyph renders regular and bold candidates locally and compares normalized 64 × 24 ink coverage and aspect ratio with the raster word. Width-based fitting is a fallback when a usable fingerprint is unavailable. The built-in catalog contains names only. A match is an estimate, and a viewer without the referenced font may substitute another face.

OCR lines become SVG text with individually positioned and styled `<tspan>` words. If line IDs are unavailable, proximity and baseline alignment determine grouping. Word width yields tracking (`letter-spacing`). Matching symbol boxes provide additional pair adjustments (`dx`). Without symbol boxes only tracking is estimated.

OCR baseline metadata supplies small angle corrections. For a strongly tilted image, enter **Text angle** before vectorizing. Recognition uses a deskewed copy and maps text and masks back to the original. This setting handles one dominant orientation per run. Mixed orientations and low contrast may still require manual review.

## Architecture

```text
Raster image
   │
   ├─ opt-in only ► Tesseract.js OCR (experimental)
   │                    │
   │                    ├── confidence filtering
   │                    ├── foreground/background color estimate
   │                    ├── font family/size/weight fit
   │                    └── native SVG <text>
   │
   ▼
Downscaled processing canvas
   │
   ├── detected text pixels selectively masked (only with successful OCR)
   │
   ▼
CIE Lab color clustering
   │
   ▼
Per-pixel cluster labels
   │
   ▼
Connected-component extraction
   │
   ▼
Boundary edge graph → closed contours
   │
   ├── round fit ─────────► <circle> / <ellipse>
   │
   └── simplify (RDP) ────► <polygon> / compound path
                              │
                              ▼
                Text + geometry object model
                              │
                              ▼
                       Object editor
                              │
                              ▼
                          SVG export
```

### Source layout

```text
.
├── index.html
├── styles.css
├── assets/
│   └── logo.svg
├── src/
│   ├── app.js
│   ├── clusters.js
│   ├── curves.js
│   ├── edges.js
│   ├── editor.js
│   ├── fonts.js
│   ├── layout.js
│   ├── ocr.js
│   ├── ocr-loader.js
│   ├── png-export.js
│   ├── serializer.js
│   ├── worker.js
│   └── vectorizer.js
├── tests/
│   ├── browser/
│   │   └── smoke.mjs
│   ├── reconstruction.test.js
│   ├── text-ocr.test.js
│   ├── ocr-loader.test.js
│   ├── png-export.test.js
│   ├── vector-quality.test.js
│   └── vectorizer.test.js
├── .github/
│   ├── workflows/
│   │   ├── pages.yml
│   │   └── test.yml
│   └── pull_request_template.md
├── CONTRIBUTING.md
├── SECURITY.md
├── LICENSE
└── package.json
```

## Algorithm

### 1. Optional experimental OCR and text reconstruction

When text detection is enabled, Tesseract.js recognizes words on the same downscaled canvas used for tracing. Low-confidence words are filtered. ClusterGlyph samples each word region to estimate foreground and background colors, estimates stroke density for font weight, and measures candidate browser fonts to choose a close family and size. Coordinates are then scaled back to the original raster dimensions. With text detection off, both OCR and text masking are skipped.

### 2. Text-aware raster masking

Before color clustering, likely glyph pixels inside detected OCR boxes are replaced with an estimated local background color. This reduces duplicate letter contours while trying to preserve the surrounding graphic region.

### 3. Perceptual color clustering

Optional edge estimation looks for a mixed pixel between two locally stable fills. It projects the blend onto the color segment or uses alpha coverage on transparency, assigns the nearest endpoint and offsets the shared contour boundary. Fine intermediate stripes can resemble antialiasing.

Sampled sRGB pixels are converted to CIE Lab. ClusterGlyph uses deterministic frequency-weighted farthest-point initialization followed by k-means iterations. RGB bins group small compression variations for seed selection, and each seed's distance is weighted by its bin's sample count. This gives real colored regions priority over rare edge artifacts, retaining distinct red and orange regions in limited-palette infographics. Centroids are learned from the original capped sample for responsiveness, then all non-transparent pixels are classified.

Palette fills use the original sRGB channel means. With **Preserve black & white** enabled, an almost-neutral mean (channel spread at most 8) becomes pure black when every channel is at most 16, or pure white when every channel is at least 247. Mid-gray, colored fills, tinted light backgrounds, and source alpha remain unchanged. This does not repair an input whose black and white pixels were already converted to gray; use the original raster in that case.

Optional hierarchical merging repeatedly joins the nearest surviving palette pair within the threshold. It recomputes pixel-weighted Lab centroids, RGB fills and opacity, with an additional distance penalty for opacity differences. The dashboard retains surviving cluster IDs.

### 4. Connected-object extraction

Color labels are only the segmentation stage. A connected-component pass then separates regions spatially, so two red objects that do not touch are exported as two independent vector objects even when both belong to the same color cluster.

Before tracing, a local label cleanup can remove low-contrast speckles. Small connected regions are merged through their adjacency graph into a nearby color, taking color distance and shared boundary length into account. They are not discarded, which avoids introducing transparent holes in opaque foregrounds. Isolated details with no opaque neighbor are kept. Palette entries retain their original cluster IDs after cleanup.

### 5. Contour tracing and polygon optimization

For each connected component, exposed raster-cell edges are emitted in a consistent orientation and chained into closed loops. Internal loops are retained so holes can be represented correctly.

Raw raster contours may contain thousands of adjacent points. ClusterGlyph first removes collinear vertices, then applies closed-polygon Ramer–Douglas–Peucker simplification.

Simplification adapts to narrow contours and checks signed area, retrying with a smaller tolerance if a line or hole would collapse. Optional quadratic rounding smooths short raster steps and shallow curves; long, sharp corners remain intact. Small same-color strokes provide overlap at shared edges to reduce antialiasing cracks. Both cleanup features can be disabled.

Cubic mode splits rings at sharp turns and fits tangent handles by chord-length least squares. Segments that exceed the fitting tolerance are subdivided. Straight edges and corners can remain line segments.

Sharp simple regions are serialized as editable SVG `<polygon>` elements. Smoothed regions and regions with holes use `<path fill-rule="evenodd">`. Their editable control-point rings remain in the object model.

### 6. Circle and ellipse recovery

Polygon area moments yield a center, principal axes and radii at output scale. The fitter checks radial errors and area before accepting a shape. Rotated ellipses use a center-based SVG transform. When normalized radial error is below the selected tolerance, a contour is emitted as a native `<circle>` or `<ellipse>` instead of a point-heavy polygon.

### 7. Semantic SVG serialization

The final object model can contain polygons, compound paths, circles, ellipses, and text. OCR objects are serialized with `x`, `y`, `font-family`, `font-size`, `font-weight`, and `fill` attributes, with XML escaping applied to recognized text.

## Run locally

Requirements: a modern browser and Python 3 for the convenience development server. Node.js 20+ is used for tests.

```bash
git clone https://github.com/vtavakkoli/ClusterGlyph.git
cd ClusterGlyph
npm run serve
```

Open:

```text
http://localhost:8080
```

There is no frontend build step. The application loads the pinned Tesseract.js browser bundle from jsDelivr only when you run vectorization with experimental OCR enabled; Tesseract language data may also be downloaded by the browser on first use. Enabling the checkbox alone does not download anything. Failed bundle downloads can be retried on a later run.

## Tests

```bash
npm test
```

The test suite covers core geometry and text-aware export behavior, including:

- polygon simplification
- circle recognition
- exact cluster-count behavior
- disconnected same-color object separation
- editable polygon serialization
- OCR confidence filtering
- positioned text-object generation
- native SVG `<text>` serialization and XML escaping
- text-mask dimension preservation
- lazy OCR loading, shared downloads, download errors, retries, and timeout recovery
- small-region merging without coverage holes, thin-line preservation, transparent input, and stable palette IDs
- edge-connected background removal while retaining white foreground details
- PNG scale and canvas-size limits

Tests also run automatically on pull requests and pushes to `main`. Browser checks cover PNG dimensions, current edits and alpha pixels, custom/original backgrounds, opt-in behavior, geometry export, OCR success/fallback with a deterministic recognition stub, editor interactions, input/worker errors, and responsive widths from 320px to 1440px. They verify integration behavior rather than OCR recognition accuracy. Desktop and mobile screenshots are saved as workflow artifacts.

To run the optional browser checks locally (Playwright is a test tool, not an application dependency):

```bash
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
npm run test:browser
```

## GitHub Pages deployment

Deployment is defined in `.github/workflows/pages.yml`.

For repository settings, configure **Settings → Pages → Build and deployment → GitHub Actions**. Pushes to `main` then deploy the static application.

## Roadmap

- WebAssembly acceleration for large rasters

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and pull-request expectations.

For security-related reports, please follow [SECURITY.md](SECURITY.md) rather than opening a public issue.

## License

Released under the [MIT License](LICENSE).

Copyright © 2026 Vahid Tavakkoli.


## Color cluster dashboard

Vectorize an image and rank the palette by pixel share, visible shape count or polygon vertices. Select a row to spotlight that group in the SVG preview. Use **Show all** to clear the spotlight. Download the CSV to compare settings. Source pixel counts refer to the cleaned working raster. Shape and vertex counts follow the current edits and background setting, excluding OCR text. Spotlight never alters the exported image.
