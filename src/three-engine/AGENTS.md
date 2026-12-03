# 3D Engine Rules

Applies to `smart-parking-frontend/src/three-engine/` and `ParkingBuilding3D/`. Frontend rules in `../../AGENTS.md` also apply to any React UI around the canvas.

Detailed HUD and material specs are in `ParkingBuilding3D/3d-spec.md` (relative to workspace root: `../../../ParkingBuilding3D/3d-spec.md`). Read it when building a new lot or changing HUD, textures, or materials.

## Structure
- Mounted via `ParkingCanvas.tsx` on `LotOverviewPage` and `Lot3DViewerPage`.
- Keep the split: `builders/` (floors, columns, slots, canopies, amenities), `building/` (camera, lighting, viewer), `interactions/` (raycaster, click, hover).
- Scene and React communicate through `EventBus` (e.g. `bus.on('slot:selected', ...)`).
- Live slot status comes from the backend via SignalR or API.

## Performance
- On unmount, always call `geometry.dispose()` and `material.dispose()` (and dispose textures) to avoid GPU memory leaks.

## Non-negotiables
- **Background**: every lot scene uses neutral studio grey `COLORS.background` (`0x38393e`). No navy, pure black, or colorful skybox.
- **Solid base**: a lot never floats in empty space. It needs a thick foundation block underneath.
- **HUD parity**: every new or edited lot must have the full standard toolset defined in `building/ui/HUD.js`. Use that file as the reference and see `ParkingBuilding3D/3d-spec.md` for the list.
- **Shared materials**: use `building/builders/TextureGenerator.js` and `building/data/colors.js` for all floors, walls, roofs, and landscaping. Do not invent new textures or colors per lot.
