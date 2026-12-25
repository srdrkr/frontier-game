# Art, portraits and sound (phases 7 and 8)

The look: a painted tabletop miniature seen from an isometric angle. The ground is warm and matte, one low sun gives long shadows, and saturated color is saved for what matters in play.

## Color rules

| Thing | Treatment |
| --- | --- |
| Ground | Ochre, olive, moss and slate. Matte, never glowing. |
| Water | Turquoise shallows to navy deeps, with surf at the shore. |
| Yields | Green disc for nutrients, orange square for materials, yellow triangle for power. Same colors on resource markers, farms, mines and collectors. |
| Settlements | A small city per faction, on a plinth ringed in its color: its own street plan, building types and centerpiece. They grow in five steps with size. Walls and 15 other facilities show up as buildings you can spot from the map. |
| Units | Figure in faction color on a dark base with a lit ring. Frame, payload and shielding each change the model. |
| Remnant | Cyan and violet glass. The only thing that shimmers. |
| Unexplored | A dark survey chart. Hills stay hidden and cast no shadows. |

## Surfaces and light

Every part is made of something: `paint`, `smooth` (paint without seams), `metal`, `glass`, `matte` or `leaf`. Left out, the color decides: grays are metal, leafy greens are leaf, the rest is paint. Pass `surface` to choose. Paint and metal get plate seams drawn by the shader, which fade out before they turn to noise.

Metal and glass mirror a small painted sky (`skyMap` in `shaders.ts`). It is used for reflections only, so it does not tint painted colors. `ao.ts` darkens the places where things meet. Beveled edges are painted a touch lighter, and buildings with windows get a parapet and a sunken roof on their own.

## Leaders

Painted busts, never photo-real: a few strong features each (hair, glasses, brows, clothes), in the finish of the map's miniatures. They are modeled by hand in code, with no photos used. Each has three faces: warm, calm and cold.

- `app/map3d/sculpt.ts`: clay for faces. Soft shapes that melt together, carving, painted tints and a mesher that also shades creases.
- `app/map3d/leaders.ts`: `BUSTS` holds each leader's features. `head`, `brows`, `hair`, `clothes` turn them into shapes. Only the face is made again for a new mood.
- `app/map3d/sculptor.ts`: a worker that sculpts in the background, one to several seconds a leader. Without workers the page does it.
- `app/Leader.tsx`: `LeaderPortrait` (live ones blink, breathe, watch the cursor and nod when `cue` changes) and `Face` for lists. The faction crest shows until a face is ready.

Eyes: keep the lids resting on the iris and little white showing. Wide open lids are what made the first version look bug eyed.

To add a leader, add an entry to `BUSTS` under the `portrait` id from `factions.json`.

## Sound

Every sound is worked out as it plays. No recordings, no files.

- `app/sound/synth.ts`: the instruments (tone, noise, bell, pad, drum, horn), a limiter and a hall.
- `app/sound/effects.ts`: one short sound per event.
- `app/sound/music.ts`: `Composer` writes one bar at a time. Four scenes: menu, calm, tense and war. Each faction has its own key and instrument in `VOICES`, and a four-note call sign.
- `app/sound/index.ts`: `play`, `callSign`, `setScore` and saved volume levels. Starts on the first click or key press, as browsers require.

`App.tsx` picks the scene: war means a fight in the last three turns with a faction you are at war with, tense means a hostile rival or a recent fight, calm is the rest.

## Code

- `app/MapView.tsx`: React side. Input, camera, route preview, minimap. Falls back to `MapView2D.tsx` without WebGL 2.
- `app/map3d/scene.ts`: the scene. Reads game state in `sync()`, owns labels, animation and the frame loop.
- `app/map3d/heightfield.ts`: turns tile elevation and rockiness into sculpted ground, six samples per tile edge.
- `app/map3d/shaders.ts`: ground, water, glass and miniature materials. Fog, borders and selection are painted in the shaders.
- `app/map3d/ao.ts`: soft contact shade, worked out from the depth of the finished picture at half size.
- `app/map3d/builder.ts`: the model kit. Beveled blocks, sculpted bodies, lathed and twisted shapes, rods and tubes, merged into one mesh per model. No art files.
- `app/map3d/cities.ts`: settlements. A street plan (`radial`, `grid` or `honeycomb`) lays out lots and a faction's `Kit` fills them.
- `app/map3d/units.ts`: units and the Remnant. Frame, payload and shielding each add their own parts.
- `app/map3d/props.ts`: improvements, resources, features, trees, rocks and lattice glass.
- `app/map3d/studio.ts`, `app/Model.tsx`: the turning 3D portraits in menus.
- `app/map3d/emblems.ts`: one emblem per research path, with parts added at each step. `app/signs.tsx`: flat signs for paths and abilities.
- `app/ui.tsx`: the shared screen frame. `SCREENS` gives each menu its color and sign; its backdrop is in `style.css`.

To restyle a faction's settlements, edit its kit in `cities.ts`. To add an improvement model, add its id to `PROPS` in `props.ts`. To make a facility visible, add it to `FACILITY` in `cities.ts`.

### Model kit in short

- Pass `win: WARM + RIBBON` to put lit windows on a part's upright faces. The shader draws them, so they cost no triangles.
- `loft(slices)` pulls a smooth skin over a row of cross-sections; `limb(a, b, slices)` does the same between two joints. Draw one again with `span` and a little `grow` to paint a stripe or panel that follows the shape.
- `bush`, `skirt` and `stone` make foliage and rock. `pool` is a patch of lamplight on the ground.
- `turn(...)` makes parts rotate and `float(...)` makes them drift up and down. `glow: BLINK + n` makes a light flash.
- Every model has two versions. Wrap small parts in `b.detail(() => ...)` and the zoomed-out version leaves them out.
- Budgets, checked by `test/models.test.ts`: settlements under 55k triangles close up, units under 15k, props under 1k in the zoomed-out version.

## Notes

- Land units at sea ride a raft (`raftModel` in `app/map3d/units.ts`) that the scene puts under them.
- The world wraps: the scene is drawn once per visible copy, so there is no seam.
- The map steps its own quality down (resolution, then plain models and no contact shade, then bloom, then shadows) if frames stay slow.
- `window.__map` exposes the scene. Set `paused = true` and call `frame(dt)` to draw single frames in tests.
- Scenery is drawn in blocks of 14 by 14 tiles, so only what is on screen costs anything.
- Not in yet: the four expansion leaders, combat animation beyond a flash, one model per Landmark.
