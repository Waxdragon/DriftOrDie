# Beachside Finish Line Race — Design Prototype

A standalone, single-player browser prototype built with Three.js and based on `Beachside Finish Line Race.png`. It uses a real-time Three.js 3D chase-camera scene with a coastal road, a blue player car, and a simple red AI rival. The four road lanes are split by color: the blue car uses lanes 1–2 and the red rival uses lanes 3–4. Gameplay is intentionally simple: accelerate, shift lanes, and collect glowing pickups. The camera follows closely so the player car remains visible. Remote multiplayer and shared team mechanics remain future scope.

## Run it

Three.js is included locally in `vendor/`, so no package install or build step is needed. From the repository directory run:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> in a regular browser tab. Don't open `index.html` directly from disk. Start Race takes you to the grid; hold **Space**, **↑**, or the on-screen **Accelerate** button to move.

## Coastal Cup circuit

The closed circuit runs through the Beachfront Sweep, Marina S-Bends, and Lighthouse Hairpin. **Watch Track Intro** on Home plays a four-second, skippable in-engine tour. **Start Race** still goes straight to the grid. The separate [MP4 tour](media/coastal-cup-track-intro.mp4) is not loaded by the game. The **Weather** tab shows live Marina and Lighthouse camera views of the actual track; the weather you choose there carries into the race without changing grip.

You can race without browser storage or optional car downloads. If a showroom car is still loading, **Start Race** uses the currently equipped car. If the game reports that 3D graphics are unavailable, enable WebGL/hardware acceleration in your browser or try another browser.

## Optional OpenStreetMap context

The circuit does not require map data. If you supply a local `map.osm` extract in the project root, open `http://localhost:8000/?osm=1` to show its streets outside the driving surface. Building footprints are not rendered and map loading does not reset the race. Attribution appears when streets are shown: © OpenStreetMap contributors.

The OSM data is available under the OpenStreetMap ODbL license. See <https://www.openstreetmap.org/copyright> for attribution and license details.

## Vehicle model

The default Garage car and AI rival use the Car Concept model from Khronos Group glTF Sample Assets, created by Eric Chadwick (CC BY 4.0). The model and license are in `assets/models/`.

The **Cars** showroom loads the following optional GLB assets from the same directory as `index.html`. These local files are ignored by Git, so a clean checkout or deployment needs its own copies if the applicable licenses permit it:

- `lamborghini_aventador_sv_police_dubai.glb`
- `ferrari_288_gto.glb`
- `2020_ferrari_roma.glb`
- `lb-works_ferrari_f40_-__free.glb`
- `nissan_r35_gt3_from_gran_turismo.glb` (preview only)

If a file is missing or fails to load, the showroom reports the failure and lets you click the car to retry. The Garage cars work without these optional files.

## Settings

Open **Settings** (⚙) from the main menu to choose a chase camera, graphics preset, motion preference, speed units, auto-throttle, and separate audio levels. Settings are saved in this browser. **Reset Defaults** restores the starting settings without touching lap records or the master mute switch. When auto-throttle is on, press Drive once to engage it, then hold **Brake** or **↓** to slow down. Pausing or switching away from the game disengages auto-throttle until you press Drive again.

## Playtest controls

- Hold **Accelerate**, **Space**, or **↑** to build speed and drive forward continuously; release to coast.
- Hold **↓** to brake; braking never reverses the car.
- Use **← / A** and **→ / D**, or the on-screen lane buttons, to switch the blue car between lanes 1 and 2.
- Lanes 3 and 4 are reserved for the red AI rival as a visual opponent placeholder.
- Collect blue speed boosts for an instant speed increase and yellow nitro pickups for a temporary speed burst.
- Click **Reset** to repeat the playtest.
- Opening Garage or Cars plays a short throttle recording from a real Lotus Elise. **Rev Engine** replays it and **♫** mutes menu and race audio. The [audio credits](media/coastal-foley/README.md) list the source. Audio loads after interaction, with synthesized cues if a file is missing.
- The close chase camera keeps the moving car visible as the 3D course passes around it.

Team multiplayer can be reconsidered after the visual/game-design prototype has been reviewed.
