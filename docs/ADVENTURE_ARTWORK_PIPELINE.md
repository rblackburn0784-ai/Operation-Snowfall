# Winter Underworld artwork pipeline — v2.9.10f

## Asset structure
All new optional image files live under `src/snowfall/platform/static/adventure-art/`.
The Python registry (`adventure_art.py`) resolves installed files only; the browser accepts only trusted local image paths. The package-data configuration includes all immediate category folders. Existing assets remain the fallback.

| Folder | Naming convention | Design size |
|---|---|---|
| maps | winter_underworld_map.webp, map_<location>.webp | 1920x1440 atlas; 768x512 cards |
| scenes | scene_<location>.webp | 1920x1080 |
| mysteries | mystery_day_1.webp … mystery_day_7.webp | 1920x1080 |
| encounters | encounter_day_1.webp … encounter_day_7.webp | 1920x1080 |
| portraits | suspect_day_<day>_<suspect_key>.webp, encounter_day_<day>.webp | 768x1024 |
| objects | item_brass_key.png, item_dispatch_envelope.png, mystery_day_<day>_<lead_key>.png | 512x512 transparent |
| collectibles | collectible_dispatch.png, collectible_<city_key>.png, collectible_encounter_<day>.png, collectible_secret_<day>.png | 512x512 transparent |
| puzzles | cipher_panel.png, safe_panel.png, lantern_panel.png | 1024x1024 |
| layers | office_drawer_open.png, office_door_open.png, alley_parcel_recovered.png | 1920x1080 transparent |
| interface, banners | Reserved for subsequent UI artwork | per component |

Location keys: office, hotel, market, alley, station, ice_house, post_office, press_room, telegraph, square, archive, cipher_room, safe_room, lantern_room. The 14 location cards are exposed by the engine only when known. Do not bake secret names or entrances into the public atlas. Static artwork itself is not secret storage; do not include puzzle answers or undiscovered clue text in files.

## Alignment
Use a fixed 16:9 1920x1080 scene, with no embedded labels. Full-canvas layers use identical framing, transparent pixels outside the changed region. Background, overlays and hotspot buttons share one canvas. Set `HOTSPOT_LAYOUTS["scene:office"]["inspect:drawer"] = (42, 72)` (initialize the mapping first), or use scene IDs mystery:<day> and encounter:<day> with action:key. Coordinates are percentages, not absolute pixels. Override positions only when custom artwork is installed. If a background fails to load, the browser hides layers and restores original hotspot positions before attempting the fallback. If the fallback fails, textual buttons remain usable.

All layered graphics are pointer-inert. Existing action names, permissions, revision/epoch handling and 44px buttons remain unchanged. Textual object controls are always the accessibility alternative. On smaller displays overlapping targets may still require the object list; actual artwork needs visual QA. Existing legacy aspect ratios may stretch on the common canvas; new assets must be 16:9.

## Delivering assets
Add files under the agreed folder and name, commit, run tests and deploy to QA. Check background framing, scene-specific hotspot placement, layers with both locked/open states, mobile touch and keyboard controls. UI banners, additional evidence and encounter object art, variant badge layers, richer animations and audio will be wired in later artwork phases. No new bespoke artwork is included in this foundation.
