# Art and the 3D map (phase 7)

The look: a painted tabletop miniature seen from an isometric angle. The ground is warm and matte, one low sun gives long shadows, and saturated color is saved for what matters in play.

## Color rules

| Thing | Treatment |
| --- | --- |
| Ground | Ochre, olive, moss and slate. Matte, never glowing. |
| Water | Turquoise shallows to navy deeps, with surf at the shore. |
| Yields | Green disc for nutrients, orange square for materials, yellow triangle for power. Same colors on resource markers, farms, mines and collectors. |
| Settlements | One building style per faction, on a plinth ringed in its color. They grow in five steps with size. |
| Units | Figure in faction color on a dark base with a lit ring. Frame, payload and shielding each change the model. |
| Remnant | Cyan and violet glass. The only thing that shimmers. |
| Unexplored | A dark survey chart. Hills stay hidden and cast no shadows. |

## Code

- `app/MapView.tsx`: React side. Input, camera, route preview, minimap. Falls back to `MapView2D.tsx` without WebGL 2.
- `app/map3d/scene.ts`: the scene. Reads game state in `sync()`, owns labels, animation and the frame loop.
- `app/map3d/heightfield.ts`: turns tile elevation and rockiness into sculpted ground, six samples per tile edge.
- `app/map3d/shaders.ts`: ground, water, glass and miniature materials. Fog, borders and selection are painted in the shaders.
- `app/map3d/models.ts`: every model, built in code from simple solids. No art files.

To restyle a faction's settlements, edit its entry in `STYLES` in `models.ts`. To add an improvement model, add its id to `MODELS`.

## Notes

- The world wraps: the scene is drawn once per visible copy, so there is no seam.
- The map steps its own quality down (resolution, then bloom, then shadows) if frames stay slow.
- `window.__map` exposes the scene. Set `paused = true` and call `frame(dt)` to draw single frames in tests.
- Not in yet: leader portraits, combat animation beyond a flash, sound, restyled menus.
