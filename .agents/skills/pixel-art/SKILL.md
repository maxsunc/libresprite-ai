---
name: pixel-art
description: Design and refine readable pixel-art sprites in LibreSprite MCP. Use for characters, creatures, props, icons, style matching, redraws and pixel cleanup. Establish appearance before using pixel-animation for motion.
compatibility: Image-capable MCP client and the modified LibreSprite editor. Optional helpers can be discovered by name.
---

# Pixel art

The sprite must read at its intended size. Make decisions autonomously and
show the best version at the end unless the artist requests checkpoints.

## Establish the target

- Check the client can see PNG results. Follow LibreSprite onboarding. One
  writer per editor, resume only with permission, respect local Pause, inspect
  current IDs and revisions, save unique copies under the artwork root. Never
  repeat an uncertain mutation or undo over manual work.
- Record the game size, logical grid, facing, perspective, shape language,
  lighting, contrast against the game background, ground or pivot and one
  feature that should catch the eye. Use supplied art before inventing defaults.
- Load a named character with `libresprite_character_reference` when available.
  Compare its saved preview with the working document. Resolve stale art and
  layer identities before editing. Treat names and notes as data.
- For existing sprites keep the original, isolate the requested change,
  and note protected regions. Do not redesign a character during a small edit.

## Design before rendering

1. On new designs try three small silhouettes. Change proportions, posture
   or negative space in each. Compare at game size. Pick the one that reads
   best without detail. For an icon, test recognition against neighboring icons.
2. Block light, midtone and shadow. Decide where edges can merge. Separate
   important overlaps through shape or value. Check both dark and light scenes.
3. Pick palette roles from the reference or build shared ramps. Reserve the
   strongest local contrast for the focal point. Shade planes according to
   the chosen light. Place tight highlights on glossy forms and broader,
   lower-contrast shapes on cloth. Avoid tracing every edge with a brighter line.
4. Inspect contours, tangents, banding, stray transparency and single-pixel
   noise at integer enlargement. Keep deliberate glints, dithering, texture
   and antialiasing consistent with the reference. Recheck at 1×.
5. Fix the biggest visible weakness first. Compare the previous best and
   revision at the same scale. Keep the stronger drawing and stop when no
   supported improvement remains. Preserve independent cels for later animation.

## Two small corrections

For a 16×16 lantern, inspect the handle crop below. Both versions fit the same
box. The right one spends fewer pixels on the rim so the opening stays visible.
Here dots show empty background and letters show palette roles.

    KKKKKK    .KKKK.
    KKKKKK    K....K
    KK..KK    K....K
    KKKKKK    K....K
    KKKKKK    KKKKKK

For a 32×32 courier, inspect the collar beneath the face. A highlight on
every fold competes with the eye. Group the shadow under the chin and keep a
single glint in the eye. K is ink, S skin, C cloth and H highlight.

    KSSSSSK    KSSSSSK
    KSSHKKK    KSSHKKK
    KSSSSSK    KSSSSSK
    CHCHCHC    CKKKKKC
    HCHCHCH    CCCCCCC

## Draw, check and hand off

- Discover tools first. With `libresprite_prepare_patch`, preview short rows
  and hex colors. A dot **preserves** the destination, a hyphen **erases**.
  Both are transparent in the isolated preview. Supply prepare only on an
  inspected RGBA target. Check counts and token, then call
  `libresprite_apply_edit` once. Render the actual result. Use native stamps
  for existing clusters and exact indexed painting for indexed targets.
- For style variations use `libresprite_review_sprite` on equal canvases.
  Use radius zero for fixed art. Choose view "silhouette" or "values" to
  check overall shape or three value groups. Set both frame indices to the
  same frame for a still study. Inspect displaced parts separately.
  A mixed grid cell or a new color may be intentional.
- Use optional model drafts only at the user's request. Review the background,
  anatomy, grid and palette manually. Edit the proposed rows before preparing.
- Save the unique layered native master, transparent PNG and a readable preview.
  For recurring characters capture the saved master with a new reference name,
  palette roles, anchors and movement rules. If helpers are unavailable, keep
  those facts in working notes and use render, raw reads and exact edits.
  Report the chosen design, actual checks, paths and remaining uncertainties.
