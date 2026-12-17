# DriftOrDie — Beachside Grand Prix

A browser-based 3D arcade racer. Race the **Coastal Cup** solo or invite a friend to a private **Coastal Duel**. Solo racing works on a static site. Online 1v1 uses the included Python server, with no accounts, package install, or build step.

## Quick start

Clone [Waxdragon/DriftOrDie](https://github.com/Waxdragon/DriftOrDie), then serve the repository root over HTTP:

```bash
git clone https://github.com/Waxdragon/DriftOrDie.git
cd DriftOrDie
python3 -m http.server 8000
```

Open <http://localhost:8000> in a modern browser with JavaScript and **WebGL 2** enabled. Don't open `index.html` directly from disk: browser modules and asset requests need an HTTP server. Python is just one way to serve the files; any static web server works. The same files can be deployed to static hosting without a build command.

Select **Start Race** to go straight to the grid, then hold **Space**, **↑**, or **Accelerate** to move. The bundled Garage car and circuit work from a fresh checkout. The five optional showroom models and the OSM extract are not required.

## Race Against Your Best

Choose **1V1 → Race Against Your Best** for a one-lap stock run at sunset. Finish once to set a baseline. On the next run, the red rival drives your fastest lap in lanes 3–4, matching your pace and lane changes while you use lanes 1–2. The HUD shows the gap and your finish-time difference. **Restart** races the latest best, and **Back** returns to 1V1.

Personal-best runs work offline and save on this browser when local storage is available. Previously recorded replays still work. The challenge has its own record, separate from solo lap times, and doesn't pay Shop coins.

## Online 1v1

1. Open the same hosted game with your friend. Select **1V1 → Create Lobby** on the host's device.
2. Send **Copy Invite** to your friend. They open the link and select **Join Lobby**. They can also enter the eight-character code in the **1V1** tab.
3. Both drivers select **Ready**, then the host selects **Start Duel**. Hold Accelerate through the countdown or press it at GO.
4. After the finish, select **Lobby**, then both select **Ready for Rematch**. The host starts the next round.

Duels are one lap at sunset. Both drivers use stock performance and get their own nitro pickups. There is no contact between cars, and no pause, solo lap record, or Shop payout. Your friend appears in the car and paint they chose, with their lane changes replayed about 0.2 s behind so motion stays smooth on slow or jittery connections. Cars use only cosmetic looks (Garage car, supported livery, exhaust color); performance stays stock. The server confirms the first finish it receives; this is casual play between friends, not an anti-cheat or ranked system.

For self-hosted online play, run `python3 server.py --port 8000` instead of `python3 -m http.server`. Put that same server behind your HTTPS tunnel or reverse proxy and share its public URL. For testing on two devices on your own LAN, run `python3 server.py --bind 0.0.0.0` and open `http://<host-LAN-IP>:8000` on both devices. A localhost invite only works on the host's device. Lobbies live in memory; keep the tabs open between races. Reloading, leaving, or losing the connection can release your seat.

## Circuit and events

The Coastal Cup is a closed, approximately **1,236 m** circuit with three named sections: **Beachfront Sweep**, **Marina S-Bends**, and **Lighthouse Hairpin**. **Watch Track Intro** on Home plays a four-second, skippable tour rendered in the game. The [standalone MP4 tour](media/coastal-cup-track-intro.mp4) is for viewing separately; the game does not load it.

| Event | Objective |
| --- | --- |
| **Coastal Sprint** | Complete five laps before the 3:45 time limit. Blue pickups give an immediate speed boost; yellow pickups trigger temporary nitro. |
| **Nitro Run** | Complete three laps before the 2:15 time limit. Collect successive nitros within three seconds of each other to reach **Super Nitro ×2** and **Overdrive ×3**. |
| **Winter Lights Cup** | Three snowy laps with a 2:15 time limit. Switch lanes to collect three of the four green festival lights in a lap and trigger a five-second Frost Boost (stock). The lights and progress reset each lap. No entry fee. |

The car follows the circuit automatically; steering input changes lanes rather than letting you drive off the route. In solo races, you use lanes 1–2 and the red rival starts alongside you in lanes 3–4. The default **Coastal Sprint** shuffles four styles: quick start, smooth line, late charge, and hard charger. The rival eases off for tight bends, changes lanes to collect its own boosts, and never adjusts its pace based on your lead. A steady run can beat some styles; using both lanes for pickups helps against the faster ones. The HUD shows who leads and by how much. If the rival finishes first, you can still finish for the same Shop payout. Pickups respawn each lap.

## Race presentation

The circuit uses mipmapped asphalt grain, faded braking marks and color-coded curbs. Sunset adds golden light and coastal haze; Rain adds a lightweight wet-road sheen, without changing grip. Cars keep tire contact shadows even on **Performance**, which disables the larger dynamic shadow maps. The compact driving controls leave room for the track. The segmented nitro gauge shows time remaining, turns amber as a boost runs out, and shows light collection progress in Winter Lights Cup. Nitro uses feathered twin plumes in both the race and the Shop preview. No extra textures or videos are downloaded for these effects.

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
- **Events:** select a solo race to see its live track preview, laps, weather and finish reward. You can pause the preview or go straight to the grid with **Race this event**.
- **Weather:** preview animated rain or snowfall from the **Marina** or **Lighthouse** camera, and pause the preview if you like. Your selection applies to Coastal Sprint and Nitro Run; Winter Lights Cup always uses Snow without changing that selection. Weather changes visibility, not grip.
- **Settings (⚙):** select a close, wide, or high chase camera; a Performance, Balanced, or Quality graphics preset; System, Reduced, or Full motion; km/h or mph; and separate Master, Engine, and Effects levels. Performance lowers rendering resolution and disables shadows. Reduced motion removes boost zoom, stops automatic preview rotation, and keeps precipitation still and less dense.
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
| **Python 3.10+** | Optional 1v1 lobby and race server; standard library only. |
| **NumPy, SciPy, FFmpeg** | Optional offline foley asset generation, not required to play. |

| Path | Responsibility |
| --- | --- |
| [`index.html`](index.html), [`style.css`](style.css), [`menu.css`](menu.css) | Entry point, startup/error screen, menus, HUD, and responsive layout. |
| [`multiplayer.js`](multiplayer.js), [`server.py`](server.py) | Private two-seat invites, synchronized countdown, rival snapshots, results, and rematches. |
| [`game.js`](game.js) | Race loop, input, vehicles, pickups, HUD, chase camera, weather, and optional OSM import. |
| [`rival.js`](rival.js) | Independent solo rival pace, lane choices, and finish timing. |
| [`ghost.js`](ghost.js) | Local personal-best recording, interpolation, and replay timing. |
| [`duel-sync.js`](duel-sync.js) | Timestamped sample buffering and interpolation for the other driver in online duels. |
| [`circuit.js`](circuit.js) | Closed route built from straight and cubic Bézier segments, distance-based sampling, road and scenery meshes, and tour cameras. The road and cars use the same route. |
| [`race-look.js`](race-look.js) | Procedural sky and road finishes, close-range lighting and shadows, and feathered nitro plumes. |
| [`precipitation.js`](precipitation.js) | GPU-animated wind-driven rain and drifting snow for the course cameras and races. |
| [`shop.js`](shop.js), [`customs-paint.js`](customs-paint.js) | Shop catalog, local wallet, equipment selection, and Garage GT livery rendering. |
| [`showroom.js`](showroom.js) | Optional model catalog, orientation and framing, and geometry batching for compatible meshes. |
| [`settings.js`](settings.js), [`audio.js`](audio.js) | Preference storage and controls; sound loading, mixing, and synthesis. |
| [`vendor/`](vendor/), [`assets/models/`](assets/models/), [`media/`](media/) | Local Three.js runtime, bundled vehicle, menu artwork, tour video, and audio. |
| [`tools/build-coastal-foley.py`](tools/build-coastal-foley.py), [`tools/coastal-foley-sources.json`](tools/coastal-foley-sources.json) | Offline race sound-pack generator and source manifest. |
| [`tools/build-showroom-revs.py`](tools/build-showroom-revs.py), [`tools/showroom-rev-sources.json`](tools/showroom-rev-sources.json) | Offline menu-rev builder and source attributions. |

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
- **Not implemented:** public matchmaking, ranked play, more than two online drivers, and event unlock progression. The Garage’s locked Gold Runner car and the Sunset Championship are placeholders. The Gold Runner paint is a separate, purchasable Shop item.

## Credits

- **Three.js** — vendored under the [MIT license](vendor/THREE-LICENSE.txt).
- **Car Concept** — Eric Chadwick, [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), [CC BY 4.0](assets/models/car-concept-license.md). Used for the Garage paint variants and the rival.
- **Lotus Elise throttle** — [victormalloy on Freesound](https://freesound.org/people/victormalloy/sounds/113205/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). See the [full sound credits](media/coastal-foley/README.md) for the OpenGameArt sources used in the race mix.
- **Optional map data** — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
