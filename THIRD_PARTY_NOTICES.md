# Third-party code and palette data

## Ma Shan Zheng

- Copyright 2018 The MaShanZheng Project Authors.
- Source: https://github.com/google/fonts/tree/main/ofl/mashanzheng
- Local font and SIL Open Font License 1.1: `dist/fonts/ma-shan-zheng.ttf` and `dist/fonts/OFL.txt`.

## Jett-Wu / Perler_Beads_Generator

- Repository: https://github.com/Jett-Wu/Perler_Beads_Generator
- Pinned commit: `aa360a1d50f9dd3d87a30354960f3f718bd412a4`
- Copyright: Copyright (c) 2026 Jett-Wu
- License: MIT, full text distributed in `dist/vendor/jett/LICENSE.txt`.
- Imported files: `src/imageToBeads.ts` and `src/palette.ts`.
- Browser artifacts: `dist/vendor/jett/conversion.mjs`, `dist/vendor/jett/palette.mjs`.
- Adaptations: types removed; browser image loading replaced by ImageData entrypoint; optional height added for padded aspect-preserving canvases; exact RGB lookup caching added without changing color decisions.

Conversion uses upstream realistic/cartoon sample profiles, weighted RGB matching, protected feature-color selection, average fallback, color merging, connected-region cleanup and neighborhood speckle reduction. This is not a CIEDE2000 implementation. Tests compare the adapter to the unmodified upstream algorithm.

The optional photo enhancement in `dist/photo-conversion.mjs` adds fractional area sampling, alpha-weighted color averages, Oklab matching, image-error-based MARD palette selection, discrete color refinement and conservative local cleanup. It retains the upstream shape/background mask; its edge background estimator is adapted from Jett-Wu's MIT converter, Copyright (c) 2026 Jett-Wu. The original adapter remains unchanged and can be selected by disabling the enhancement. Cartoon mode still uses the original converter.

Oklab conversion uses the equations published by Björn Ottosson in [A perceptual color space for image processing](https://bottosson.github.io/posts/oklab/). Constants are implemented directly; no third-party color library is bundled.

Photo palette selection and assignment weight squared chromatic-coordinate error by 1.8, with an additional squared penalty for lightness gaps exceeding 0.025. This custom tradeoff favors color character while discouraging large brightness changes; it is not a standard Oklab distance or a universal perceptual-quality guarantee. Palette slots can be swapped or refilled after clustering, with swaps accepted only when the full-image weighted objective improves. Region-refinement fidelity guards still use unweighted squared Oklab error.

Small grids up to 64 × 64 can retain source-supported bead colors with center-weighted votes, protected dark details and a small number of minority accent colors. Whole-cell area averages still guide palette selection; voting avoids intermediate mixed colors across important boundaries. Blank cells and the requested color cap are preserved. These are local additions, not features attributed to upstream.

Palette-wide error budgets and per-cell fidelity checks constrain accent protection, source voting and neighborhood recoloring. Strong, source-supported dark details can retain local contrast. These checks reduce measured shading regressions; they do not guarantee optimal perceptual quality for every photo.

All photo grid sizes additionally use constrained neighboring-cell refinement. Its objective combines per-cell Oklab fidelity, signed source-gradient fidelity and a weak-boundary fragmentation cost. Candidates remain physical palette colors, transparent cells stay empty, and source-supported dark details outside the fidelity budget are retained. This local addition targets coherent shading rather than semantic object recognition; it does not claim to identify faces or other subjects.

Region refinement protects exact selected-palette matches and coherent narrow ridges/valleys, including low-contrast vertical and diagonal details. Its aggregate squared Oklab color error is capped at 1% above the input to this stage (plus floating-point tolerance), reverting the most costly recolorings if needed. This bound applies to the region-refinement stage, before any separately requested speckle cleanup, and is not a guarantee about subjective image quality.

The importer provides a single small-photo result, not sharpness variants. Square framing supports 100–250% crop zoom, mouse/touch drag positioning and keyboard arrow positioning, with a 50 × 50 / 24-color preset.

MARD 221/291 reference RGB values are copied from this repository, not independently measured or certified by MARD. Screens and bead batches can differ; verify the physical color card before buying beads. MARD complete palette includes extended/special series.

The imported runtime modules and full upstream MIT license remain in `dist/vendor/jett/`. Test photos copied from the same pinned upstream project are kept in `tests/fixtures/` with a license copy.

`dist/photo-regions.mjs` is a local connected-region extension, not upstream code. It builds deterministic connected source regions with bounded color range and variance, protects narrow source ridges, and proposes shared base/shadow/highlight colors from the already used physical palette. A proposal is accepted only when it does not increase unweighted squared Oklab error, the measured signed strong-edge error, or four-neighbor isolated-cell count (apart from numerical tolerance). The established baseline remains the fallback; empty cells, color cap and actual color codes are retained. Explicit background removal and cleanup requests use the baseline path. These are objective safeguards, not a guarantee of subjective quality for every photograph.

## Editing color tools

`dist/color-edit.mjs` additionally adapts `adjustRgb`, `mergeCloseLayerColors`, `areLayerColorsClose` and RGB/HSL helpers from `src/App.tsx` at the same pinned Jett-Wu commit, Copyright (c) 2026 Jett-Wu, MIT. The full license remains in `dist/vendor/jett/LICENSE.txt`. Wrappers convert integer editor indices to upstream color IDs and map adjusted RGB back into the current MARD palette. The five adjustment ranges and four cleanup strengths follow the upstream implementation. The local side-panel UI applies slider changes directly to the project from an immutable session baseline, auto-saves them and supports reset and one-step undo. Unrelated edits seal the session, so a later slider change cannot overwrite subsequent drawing or cleanup. Cleanup is an explicit button action. Mobile uses the same controls in the palette panel with an inline live thumbnail. No color-tool modal remains. Our editor has a single layer, so these tools operate on the whole pattern; upstream layer visibility/locking is not added. `dist/recolor-preview.mjs` is a local overlay for the upstream-style recolor interaction. The earlier custom Oklab three-level merge feature was removed.

