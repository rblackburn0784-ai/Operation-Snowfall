# v2.9.10f — Artwork Engine & Visual Foundations

- Dedicated optional artwork registry and package-data rules for scene, map, mystery, encounter, portrait, object, puzzle, collectible and overlay assets.
- Single 16:9 scene renderer for exploration, mysteries and encounters; server-owned percentage layout overrides and existing state-driven transparent layers.
- Local-path validation, installed-file detection, lazy optional artwork, fallback image error handling and original hotspot coordinate restoration. Accessible action lists and original security/gameplay semantics are retained.
- Map cards, inventory, suspect interviews, evidence, encounter portraits, puzzle panels and earned collectible art can receive optional graphics without changing gameplay. Existing art is reused until replacements are supplied.
- Responsive artwork and reduced-motion CSS. Added registry and browser regressions. See ADVENTURE_ARTWORK_PIPELINE.md for filenames and integration instructions.
