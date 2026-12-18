# DriftOrDie — Beachside Grand Prix

A browser-based 3D arcade racer. Race the **Coastal Cup** solo or invite up to five friends to a private **Coastal Team Duel**. Solo racing works on a static site. Online play uses the included Python server, with no accounts, package install, or build step.

## Quick start

Clone [Waxdragon/DriftOrDie](https://github.com/Waxdragon/DriftOrDie), then serve the repository root over HTTP:

```bash
git clone https://github.com/Waxdragon/DriftOrDie.git
cd DriftOrDie
python3 -m http.server 8000
```

Open <http://localhost:8000> in a modern browser with JavaScript and **WebGL 2** enabled. Don't open `index.html` directly from disk: browser modules and asset requests need an HTTP server. Python is just one way to serve the files; any static web server works. The same files can be deployed to static hosting without a build command.

Select **Start Race** to go straight to the grid, then hold **Space**, **↑**, or **Accelerate** to move. The whole menu works from the keyboard: see [Keyboard-only play](#keyboard-only-play). The bundled Garage car and circuit work from a fresh checkout; showroom models and the OSM extract are optional.

## Race Against Your Best

Choose **1V1 → Race Against Your Best** for a one-lap stock run at sunset. Finish once to set a baseline. On the next run, the red rival drives your fastest lap in lanes 3–4, matching your pace and lane changes while you use lanes 1–2. The HUD shows the gap and your finish-time difference. **Restart** races the latest best, and **Back** returns to 1V1.

Personal-best runs work offline and save on this browser when local storage is available. West Bay has its own lap records and red-rival traces; records from the shorter route remain stored but are not replayed on the new loop. The challenge is separate from solo lap times and doesn't pay Shop coins.

## Online Team Duel (1–3 players per side)

1. In **1V1**, enter your **Username**, then select **Create Lobby** and share **Copy Invite**. Friends can also join with the eight-character room code. This is a display name, not an account. Change it any time in the lobby with **Save Name**.
2. The lobby balances new arrivals between **Tide** and **Flare**, but the teams don't have to match. Use **Switch Team** to set up 2v1, 3v1, 3v2, or an even race. The first player on each side captains its shared car; use **Give Wheel** to change captains. Each team races with its captain's **Final Equip** selection, locked in by **Ready**.
3. The host picks the race length (**5 laps by default**, or **1** or **3**). Everyone selects **Ready**, then the room host selects **Start Race**. Hold **Space**, **↑**, or **Accelerate** to vote for power. Every player on a team, including the captain, must hold their pedal: **1 of 1**, **2 of 2**, or **3 of 3**. If anyone lets go, their car coasts to a stop. Auto-throttle is off online. Only captains steer with **← / →**, **A / D**, or the on-screen **Left / Right** controls. Steering is continuous across the road, not a lane switch.
4. The live HUD shows both teams' pedals. Holding together as a full crew charges **Sync Boost** on teams of two or three; it replaces lane pickups online. Tap a quick call or press **1–4** to send it to your teammates. At the finish, choose **Lobby** to see the result and pedal stats, then ready up for a rematch. If a player leaves during the race, their team forfeits; the pedal requirement never drops mid-race.

Duels use stock performance at sunset. The camera follows the shared car on every teammate's screen. A late or missing optional showroom download uses a stand-in without blocking the grid. There is no pause, solo lap record, or Shop payout. Remote positions are buffered for smoothness. This is casual play: the captain's browser runs its car, and the server confirms the first finish it receives, so this isn't ranked or server-authoritative physics.

For self-hosted online play, run `python3 server.py --port 8000` instead of `python3 -m http.server`. Put that same server behind your HTTPS tunnel or reverse proxy and share its public URL. For testing on two devices on your own LAN, run `python3 server.py --bind 0.0.0.0` and open `http://<host-LAN-IP>:8000` on both devices. A localhost invite only works on the host's device. Lobbies live in memory; keep the tabs open between races. Reloading, leaving, or losing the connection can release your seat.

## Circuit and events

The Coastal Cup now runs **2,038 m** per lap. From **Beachfront Sweep**, **Marina S-Bends**, and **Lighthouse Hairpin**, it crosses the new **Sunset Viaduct** and curves past the cliffside observatory and wind turbines at **Cliffside Point** before returning to the grid. **Watch Track Intro** on Home includes the viaduct, and Weather has its own Viaduct camera. The [standalone MP4 tour](media/coastal-cup-track-intro.mp4) shows the earlier loop and isn't loaded by the game.

The top-left minimap follows your steering and the rival's live position. A rival off the radar gets an edge marker. Click the map or press **M** to switch between the driving radar and the full circuit.

| Event | Objective |
| --- | --- |
| **Coastal Sprint** | Complete five laps before the 5:00 time limit. Blue pickups give an immediate speed boost; yellow pickups trigger temporary nitro. |
| **Nitro Run** | Complete three laps before the 3:00 time limit. Collect successive nitros within three seconds of each other to reach **Super Nitro ×2** and **Overdrive ×3**. |
| **Phillip Island GP** | Two laps of a second circuit, rebuilt from the real **Phillip Island Grand Prix Circuit** in Victoria, Australia, with a 5:40 time limit and a red rival. Pays **320** coins. Solo only; team duels and Race Against Your Best stay on West Bay. |
| **Winter Lights Cup** | Three snowy laps with a 3:00 time limit. Switch lanes to collect three of the four green festival lights in a lap and trigger a five-second Frost Boost (stock). The lights and progress reset each lap. No entry fee. |

### Phillip Island Grand Prix Circuit

Choose **Phillip Island GP** in **Events**. The route comes from the real circuit's OpenStreetMap geometry, with heights from the Copernicus 90 m elevation model: it climbs and falls about 50 m between the Gardner Straight, Doohan Corner, the Southern Loop, Siberia, Lukey Heights, the Honda hairpin and Stoner Corner. The relief is exaggerated about 2.2×, and the whole track is scaled by roughly 1.15× so its tightest hairpins fit the game's wide four-lane road, so a lap is **5.1 km** rather than the real 4.4 km. Corner names mark the nearest matching bend on the real layout and are approximate. Cliffs, sea stacks, Norfolk pines, tea-tree scrub, the pit garages and grandstand, and a 3D coastline surround the road; weather, tune and car choices all work as on West Bay. Its lap records are stored separately. The circuit loads the first time you select the event, so West Bay never waits for it.

To rebuild the route from the saved source data run `python3 tools/build-phillip-island.py`. The source file `tools/data/phillip-island-source.json` holds the OSM way, its node elevations and a 100 m terrain grid; the script writes `src/race/island-data.js`.

The car follows the circuit automatically; steering input changes lanes rather than letting you drive off the route. In solo races, you use lanes 1–2 and the red rival starts alongside you in lanes 3–4. The default **Coastal Sprint** shuffles four styles: quick start, smooth line, late charge, and hard charger. The rival eases off for tight bends, changes lanes to collect its own boosts, and never adjusts its pace based on your lead. A steady run can beat some styles; using both lanes for pickups helps against the faster ones. The HUD shows who leads and by how much. If the rival finishes first, you can still finish for the same Shop payout. Pickups respawn each lap.

## Race presentation

The circuit uses mipmapped asphalt grain, faded braking marks and color-coded curbs. Sunset adds golden light and coastal haze; Rain adds a lightweight wet-road sheen, without changing grip. Cars keep tire contact shadows even on **Performance**, which disables the larger dynamic shadow maps. The compact driving controls leave room for the track. The segmented nitro gauge shows time remaining, turns amber as a boost runs out, and shows light collection progress in Winter Lights Cup. Nitro uses feathered twin plumes in both the race and the Shop preview. No extra textures or videos are downloaded for these effects.

## Controls

| Action | Keyboard | On screen |
| --- | --- | --- |
| Accelerate | Hold **Space** or **↑**; release to coast | Hold **Accelerate** |
| Brake | Hold **↓** | Hold **Brake** on touch devices or when auto-throttle is enabled |
| Change lanes | **← / A** or **→ / D** | **Lane 1** or **Lane 2** |
| Pause or resume | **Esc** or **P** during a race | **Pause / Resume** |
| Restart | **R** while paused, on the grid, or finished; **Enter** from the finish screen | **Restart** |
| Back to the menu | **Q** or **Backspace** while paused, on the grid, or finished; **Esc** on the grid or finish screen | **Menu** |
| Skip the track intro | **Esc** | **Skip Intro** |
| Mute or unmute | — | **♫** in the menu or race HUD |

## Keyboard-only play

| In the menu | Keys |
| --- | --- |
| Change tab | **Page Up / Page Down**, **Page Left / Page Right**, **← / →** on the tab row, or **1–8** |
| Move between controls | **↑ ↓ ← →** jump to the nearest control in that direction; **Tab / Shift+Tab** also work |
| Activate | **Enter** (also toggles checkboxes and opens dropdowns); **Enter** on Home with nothing focused starts a race |
| Back out | **Esc** leaves a field, then returns Home; **Space** returns Home from any tab |
| Sliders and text | **← / →** adjust a slider or move the caret; at the edge of a text field the arrow moves on |

In a solo race, **Esc** pauses and resumes. While paused, **R** restarts and **Q** returns to the menu. In a team duel, **Esc** focuses **Leave** (then **Enter**), or returns to the lobby after the finish.

## Menus and settings

- **Home:** preview the equipped car, check the selected event and weather, watch the track intro, or start a race.
- **Garage:** tap a car to view it, then press **Final Equip** to use it. Only the equipped car races, in solo races and in 1V1; the **Current car** is shown on Home, Garage, Cars, and 1V1, and is remembered next time. Choose from five paint variants of the bundled Car Concept: Ocean, Sunset, Emerald, Orange, or Purple GT. Drag the preview to rotate it. These variants share the same driving model.
- **Cars:** rotate supported (tap to view, then **Final Equip**) optional GLB models. The Nissan GT-R GT3 is preview-only. If a model is still loading, starting a race uses the currently equipped car; if a load fails, select the model again to retry.
- **Shop (Coastal Customs):** view a style or tune against your current setup. Buy with race coins, then **Equip** to use it. Garage GTs support Marina Motors stripes with a door number and the Gold Runner paint; all playable cars support colored nitro flames and one tune at a time. **Test Nitro** previews the flame without changing the car.
- **Events:** select a solo race to see its live track preview, laps, weather and finish reward. You can pause the preview or go straight to the grid with **Race this event**.
- **Weather:** preview animated rain or snowfall from the **Marina** or **Lighthouse** camera, and pause the preview if you like. Your selection applies to Coastal Sprint, Nitro Run and Phillip Island GP; Winter Lights Cup always uses Snow without changing that selection. Weather changes visibility, not grip.
- **Settings:** the Driving, Display, and Audio Mix sections let you choose a chase camera, auto-throttle, units, graphics, motion, and separate Master, Engine, and Effects levels. Performance lowers rendering resolution and disables shadows. Reduced motion removes boost zoom, stops automatic preview rotation, and keeps precipitation still and less dense.
- **Auto-throttle:** off by default. When enabled, press **Space** or **Drive** once to engage it. Braking takes priority. Pausing, changing tabs, or leaving the game window releases the input; press **Drive** again to re-engage.

Settings, the separate mute toggle, and the best lap are stored locally in the browser when storage is available. **Reset Defaults** changes the settings only; it does not clear the best lap or unmute the game.

## Coastal Customs economy

Start with **500 coins**. A completed Coastal Sprint or Winter Lights Cup pays **200**, and a completed Nitro Run pays **150**; restarting or timing out does not pay. Use **Shop** on the finish screen to spend those coins without reloading. Purchases, equipped parts, and coins are saved in the current browser. Stock setup is always free, and tuned lap records do not overwrite the existing stock record.

## Audio

Sound starts after the first user interaction. Racing uses the bundled hybrid foley pack for the engine, gear shifts, pickups, race cues, coastal wind, surf, and rain. Engine pitch responds to speed, gear, and throttle. Local samples load on demand, and synthesized audio covers missing or loading cues without blocking play.

Garage and Cars play a distinct recorded rev for each car. **Rev Engine** replays it. The default Ocean GT still uses its original Lotus Elise clip. The Aventador SV, Roma, and F40 use recordings of those models; the 288 GTO and GT-R GT3 use related-car recordings. Fictional Garage GTs use distinct real-car sounds. See the [foley documentation](media/coastal-foley/README.md) for clips, credits, and rebuild instructions.

## Tech stack and project layout

| Technology | Role |
| --- | --- |
| **HTML, CSS, vanilla JavaScript (ES modules)** | Static entry point, responsive menus and HUD, input, and game state. Native browser import maps resolve the vendored Three.js modules. |
| **Three.js r165 + WebGL 2** | Real-time 3D scene, lighting, shadows, chase cameras, weather, and rotating car previews. The included `GLTFLoader` reads glTF 2.0 binary models (`.glb`). |
| **Web Audio API** | Local WAV/MP3 playback, synthesized fallback sounds, and volume mixing. |
| **Web Storage API (`localStorage`)** | Browser-local preferences, mute state, lap records, and Shop wallet/loadout. No server-side storage. |
| **Python 3.10+** | Optional online lobby and race server; standard library only. |
| **NumPy, SciPy, FFmpeg** | Optional offline foley asset generation, not required to play. |

| Path | Responsibility |
| --- | --- |
| [`index.html`](index.html) | Browser entry point, menus, and race HUD markup. |
| [`server.py`](server.py) | Optional HTTP and team duel server; serves the same entry point. |
| [`src/game.js`](src/game.js), [`src/audio.js`](src/audio.js) | Race loop, input, camera, and sound. |
| [`src/race/`](src/race/) | West Bay and Phillip Island circuits (geometry, terrain, scenery), solo rivals, and personal-best replays. |
| [`src/rendering/`](src/rendering/) | Sky, road finishes, lighting, shadows, nitro plumes, rain, and snow. |
| [`src/cars/`](src/cars/) | Showroom models, Shop catalog and wallet, tuning, and livery rendering. |
| [`src/online/`](src/online/) | Team lobby client, shared-car controls, and network smoothing. |
| [`src/ui/`](src/ui/) | Settings and race minimap. |
| [`styles/`](styles/) | Menu and race HUD styles, including responsive layouts. |
| [`assets/models/`](assets/models/), [`media/`](media/), [`vendor/`](vendor/) | Bundled car, artwork/video/audio, and vendored Three.js. |
| [`tests/`](tests/), [`tools/`](tools/) | Regression tests and offline audio generation scripts with source manifests. |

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
- **Not implemented:** public matchmaking, ranked play, more than six players per lobby, and event unlock progression. The Garage’s locked Gold Runner car and the Sunset Championship are placeholders. The Gold Runner paint is a separate, purchasable Shop item.

## Credits

- **Three.js** — vendored under the [MIT license](vendor/THREE-LICENSE.txt).
- **Car Concept** — Eric Chadwick, [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), [CC BY 4.0](assets/models/car-concept-license.md). Used for the Garage paint variants and the rival.
- **Lotus Elise throttle** — [victormalloy on Freesound](https://freesound.org/people/victormalloy/sounds/113205/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [full sound credits](media/coastal-foley/README.md) for the OpenGameArt sources used in the race mix.
- **Optional map data** — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- **Phillip Island circuit** — route geometry © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)), way 43598473; elevation from the Copernicus GLO-90 digital elevation model via the [Open-Meteo Elevation API](https://open-meteo.com/en/docs/elevation-api) (CC BY 4.0).
