# Beachside Finish Line Race — Design Prototype

A standalone, single-player browser prototype built with Three.js and based on `Beachside Finish Line Race.png`. It uses a real-time Three.js 3D chase-camera scene with a coastal road and one blue player sports car. Gameplay is intentionally simple: accelerate, change between two lanes, and collect glowing speed pickups. The camera follows closely behind so the player car remains visible. Opponent teams and the red rival car are future scope; team structure, room codes, online multiplayer, and network/server code are removed for now.

## Run it

Three.js is included locally in `vendor/`, so no package install or build step is needed. From the repository directory run:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Playtest controls

- Hold **Accelerate** or **Space** to build speed and drive forward continuously; release to coast.
- Use **← / A** and **→ / D**, or the on-screen lane buttons, to switch between lane 1 and lane 2.
- Collect blue speed boosts for an instant speed increase and yellow nitro pickups for a temporary speed burst.
- Click **Reset** to repeat the playtest.
- The close chase camera keeps the moving car visible as the 3D course passes around it.

Team multiplayer can be reconsidered after the visual/game-design prototype has been reviewed.
