# Dark wizard MCP demo

- `dark-wizard-demo.mp4`: 36-second, 1280 × 720 H.264 split-screen presentation, 20 fps, no audio.
- `dark-wizard-demo.gif`: smaller, shortened inline README preview.
- `dark-wizard-demo-poster.png`: static preview of the final scene.
- `dark-floating-wizard.gif`: native LibreSprite export, nearest-neighbor 6× scale.
- `dark-floating-wizard.aseprite`: editable 96 × 96 source, eight 100 ms frames.

## What was actually performed

The agent launched the development LibreSprite editor, connected and explicitly
resumed the MCP bridge, created a transparent sprite, and applied pixel batches
for the silhouette, shading/staff, and magical highlights. Pixel geometry was
prepared programmatically by the agent and applied using `libresprite_set_pixels`;
it was not drawn manually with a mouse. Native undo/redo recovered intermediate
stages for PNG export. The agent added animation frames through
`libresprite_add_frame`, painted each frame, saved the native document with
`libresprite_save`, and exported the finished GIF with `libresprite_export_animation`.

The right-hand artwork comes from `libresprite_export_png` results, checked
pixel-for-pixel against the intended edits. The checkerboard, text panels, and
progress bar are presentation graphics added afterward. The left panel is a
condensed prompt and agent plan, not a captured conversation; individual steps
are held on screen for readability rather than reflecting tool execution times.
The final hover plays at its native 100 ms frame timing.

The screen-capture tool could not locate the development editor window, so this
is **not** a continuous screen recording and does not show the native editor UI.
No unrelated desktop content, local paths, credentials, or audio are included.

## Validation

The MP4 was independently decoded after encoding: 720 frames at 20 fps,
1280 × 720, 36 seconds. All eleven source canvas exports (three drawing stages
and eight animation frames) were compared against their intended RGBA pixels.
The README preview GIF was reopened and checked for twelve presentation frames.
