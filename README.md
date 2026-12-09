# Beachside Finish Line Race — Design Prototype

A standalone, single-player browser prototype built with Three.js and based on `Beachside Finish Line Race.png`. It uses a real-time Three.js 3D chase-camera scene with a coastal road, a blue player car, and a simple red AI rival. The four road lanes are split by color: the blue car uses lanes 1–2 and the red rival uses lanes 3–4. Gameplay is intentionally simple: accelerate, shift lanes, and collect glowing pickups. The camera follows closely so the player car remains visible. Remote multiplayer and shared team mechanics remain future scope.

## Run it

Three.js is included locally in `vendor/`, so no package install or build step is needed. From the repository directory run:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## OpenStreetMap context

`map.osm` is an OpenStreetMap extract of the supplied Chennai/Abhiramapuram area. The game loads it in the browser, converts mapped building footprints and streets into a stylized 3D district, and builds the race route from CP Ramaswamy Road, Abhiramapuram 4th Street, and Warren Road. The cars, boosts, HUD, and track markings remain custom game content. Map attribution is shown in the game: © OpenStreetMap contributors.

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

## Playtest controls

- Hold **Accelerate**, **Space**, or **↑** to build speed and drive forward continuously; release to coast.
- Hold **↓** to brake; braking never reverses the car.
- Use **← / A** and **→ / D**, or the on-screen lane buttons, to switch the blue car between lanes 1 and 2.
- Lanes 3 and 4 are reserved for the red AI rival as a visual opponent placeholder.
- Collect blue speed boosts for an instant speed increase and yellow nitro pickups for a temporary speed burst.
- Click **Reset** to repeat the playtest.
- The close chase camera keeps the moving car visible as the 3D course passes around it.

Team multiplayer can be reconsidered after the visual/game-design prototype has been reviewed.
