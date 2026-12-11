# DriftOrDie — Beachside Grand Prix

A single-player, browser-based 3D arcade racing prototype. Race the **Coastal Cup** from a third-person chase camera, switch lanes to line up pickups, and try to beat your best lap. The game runs as a static site: no account, backend, package install, or build step is required.

## Quick start

Clone [Waxdragon/DriftOrDie](https://github.com/Waxdragon/DriftOrDie), then serve the repository root over HTTP:

```bash
git clone https://github.com/Waxdragon/DriftOrDie.git
cd DriftOrDie
python3 -m http.server 8000
```

Open <http://localhost:8000> in a modern browser with JavaScript and **WebGL 2** enabled. Don't open `index.html` directly from disk: browser modules and asset requests need an HTTP server. Python is just one way to serve the files; any static web server works. The same files can be deployed to static hosting without a build command.

Select **Start Race** to go straight to the grid, then hold **Space**, **↑**, or **Accelerate** to move. The bundled Garage car and circuit work from a fresh checkout. The five optional showroom models and the OSM extract are not required.

## Circuit and events

The Coastal Cup is a closed, approximately **1,236 m** circuit with three named sections: **Beachfront Sweep**, **Marina S-Bends**, and **Lighthouse Hairpin**. **Watch Track Intro** on Home plays a four-second, skippable tour rendered in the game. The [standalone MP4 tour](media/coastal-cup-track-intro.mp4) is for viewing separately; the game does not load it.

| Event | Objective |
| --- | --- |
| **Coastal Sprint** | Complete five laps before the 3:45 time limit. Blue pickups give an immediate speed boost; yellow pickups trigger temporary nitro. |
| **Nitro Run** | Complete three laps before the 2:15 time limit. Collect successive nitros within three seconds of each other to reach **Super Nitro ×2** and **Overdrive ×3**. |

The car follows the circuit automatically; steering input changes lanes rather than letting you drive off the route. The player uses lanes 1–2. A scripted rival uses lanes 3–4 and serves as a visual opponent, not a competitive AI driver. Pickups respawn each lap. The HUD shows distance within the lap, lap count, current and best lap times, lane, speed, and boost status.

## Controls

| Action | Keyboard | On screen |
| --- | --- | --- |
| Accelerate | Hold **Space** or **↑**; release to coast | Hold **Accelerate** |
| Brake | Hold **↓** | Hold **Brake** on touch devices or when auto-throttle is enabled |
| Change lanes | **← / A** or **→ / D** | **Lane 1** or **Lane 2** |
| Pause or resume | **P** during a race | **Pause / Resume** |
| Restart | **Enter** from the finish screen | **Restart** |
| Skip the track intro | **Esc** | **Skip Intro** |
| Mute or unmute | — | **♫** in the menu or race HUD |

## Menus and settings

- **Home:** preview the equipped car, check the selected event and weather, watch the track intro, or start a race.
- **Garage:** choose from five paint variants of the bundled Car Concept: Ocean, Sunset, Emerald, Orange, or Purple GT. Drag the preview to rotate it. These variants share the same driving model.
- **Cars:** rotate and equip supported optional GLB models. The Nissan GT-R GT3 is preview-only. If a model is still loading, starting a race uses the currently equipped car; if a load fails, select the model again to retry.
- **Shop (Coastal Customs):** view a style or tune against your current setup. Buy with race coins, then **Equip** to use it. Garage GTs support Marina Motors stripes with a door number and the Gold Runner paint; all playable cars support colored nitro flames and one tune at a time. **Test Nitro** previews the flame without changing the car.
- **Weather:** choose **Sunset**, **Rain**, or **Snow** and see the live circuit from the **Marina** or **Lighthouse** camera. Weather carries into the race and changes lighting, visibility, and particles, not grip.
- **Settings (⚙):** select a close, wide, or high chase camera; a Performance, Balanced, or Quality graphics preset; System, Reduced, or Full motion; km/h or mph; and separate Master, Engine, and Effects levels. Performance lowers rendering resolution and disables shadows. Reduced motion removes boost zoom and stops automatic preview rotation.
- **Auto-throttle:** off by default. When enabled, press **Space** or **Drive** once to engage it. Braking takes priority. Pausing, changing tabs, or leaving the game window releases the input; press **Drive** again to re-engage.

Settings, the separate mute toggle, and the best lap are stored locally in the browser when storage is available. **Reset Defaults** changes the settings only; it does not clear the best lap or unmute the game.

## Coastal Customs economy

Start with **500 coins**. A completed Coastal Sprint pays **200**, and a completed Nitro Run pays **150**; restarting or timing out does not pay. Use **Shop** on the finish screen to spend those coins without reloading. Purchases, equipped parts, and coins are saved in the current browser. Stock setup is always free, and tuned lap records do not overwrite the existing stock record.

## Audio

Sound starts after the first user interaction. Racing uses the bundled hybrid foley pack for the engine, gear shifts, pickups, race cues, coastal wind, surf, and rain. Engine pitch responds to speed, gear, and throttle. Local samples load on demand, and synthesized audio covers missing or loading cues without blocking play.

Garage and Cars play a short, real **Lotus Elise** throttle recording. **Rev Engine** replays it. Playback pitch varies slightly with car selection; it is not a separate recording for each vehicle. See the [foley documentation](media/coastal-foley/README.md) for credits, source recordings, comparison mixes, and rebuild instructions.

## Tech stack and project layout

| Technology | Role |
| --- | --- |
| **HTML, CSS, vanilla JavaScript (ES modules)** | Static entry point, responsive menus and HUD, input, and game state. Native browser import maps resolve the vendored Three.js modules. |
| **Three.js r165 + WebGL 2** | Real-time 3D scene, lighting, shadows, chase cameras, weather, and rotating car previews. The included `GLTFLoader` reads glTF 2.0 binary models (`.glb`). |
| **Web Audio API** | Local WAV/MP3 playback, synthesized fallback sounds, and volume mixing. |
| **Web Storage API (`localStorage`)** | Browser-local preferences, mute state, lap records, and Shop wallet/loadout. No server-side storage. |
| **Python 3, NumPy, SciPy, FFmpeg** | Optional offline foley asset generation. None are game runtime dependencies. |

| Path | Responsibility |
| --- | --- |
| [`index.html`](index.html), [`style.css`](style.css), [`menu.css`](menu.css) | Entry point, startup/error screen, menus, HUD, and responsive layout. |
| [`game.js`](game.js) | Race loop, input, vehicles, pickups, HUD, chase camera, weather, and optional OSM import. |
| [`circuit.js`](circuit.js) | Closed route built from straight and cubic Bézier segments, distance-based sampling, road and scenery meshes, and tour cameras. The road and cars use the same route. |
| [`shop.js`](shop.js), [`customs-paint.js`](customs-paint.js) | Shop catalog, local wallet, equipment selection, and Garage GT livery rendering. |
| [`showroom.js`](showroom.js) | Optional model catalog, orientation and framing, and geometry batching for compatible meshes. |
| [`settings.js`](settings.js), [`audio.js`](audio.js) | Preference storage and controls; sound loading, mixing, and synthesis. |
| [`vendor/`](vendor/), [`assets/models/`](assets/models/), [`media/`](media/) | Local Three.js runtime, bundled vehicle, menu artwork, tour video, and audio. |
| [`tools/build-coastal-foley.py`](tools/build-coastal-foley.py), [`tools/coastal-foley-sources.json`](tools/coastal-foley-sources.json) | Offline sound-pack generator and source manifest. |

## Optional assets

### Showroom models

Place the files below alongside `index.html` to enable their previews. These files are ignored by Git and are **not** included in a normal clone. Obtain your own copies, and check each model's license before sharing or deploying it.

| Model | Filename | Use |
| --- | --- | --- |
| Lamborghini Aventador | `lamborghini_aventador_sv_police_dubai.glb` | Preview and race |
| Ferrari 288 GTO | `ferrari_288_gto.glb` | Preview and race |
| Ferrari Roma | `2020_ferrari_roma.glb` | Preview and race |
| LB Works Ferrari F40 | `lb-works_ferrari_f40_-__free.glb` | Preview and race |
| Nissan GT-R GT3 | `nissan_r35_gt3_from_gran_turismo.glb` | Preview only |

### OpenStreetMap scenery

Place a local `map.osm` XML extract with bounds, nodes, and highway ways alongside `index.html`, then open <http://localhost:8000/?osm=1>. Only streets outside the driving surface are rendered as scenery. The game does not render OSM buildings, use OSM for the race route, or require the extract to start. The scene shows **© OpenStreetMap contributors** when streets are loaded. See the [OpenStreetMap attribution and ODbL details](https://www.openstreetmap.org/copyright).

## Troubleshooting and prototype scope

- **Game does not start:** use the HTTP URL instead of `file://`. If 3D graphics are unavailable, enable hardware acceleration or try another WebGL 2-capable browser. On slower devices, try the **Performance** preset once the menu loads.
- **No sound:** interact with the page first, then check the **♫** toggle and Settings volume levels.
- **Car preview is missing:** check the exact GLB filename and its location. The Garage cars still work without those optional files.
- **Not implemented:** online multiplayer, a competitive opponent, and event unlock progression. The Garage’s locked Gold Runner car and the Sunset Championship are placeholders. The Gold Runner paint is a separate, purchasable Shop item.

## Credits

- **Three.js** — vendored under the [MIT license](vendor/THREE-LICENSE.txt).
- **Car Concept** — Eric Chadwick, [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), [CC BY 4.0](assets/models/car-concept-license.md). Used for the Garage paint variants and the rival.
- **Lotus Elise throttle** — [victormalloy on Freesound](https://freesound.org/people/victormalloy/sounds/113205/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [full sound credits](media/coastal-foley/README.md) for the OpenGameArt sources used in the race mix.
- **Optional map data** — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
