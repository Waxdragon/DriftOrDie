# Beachside Finish Line Race

A fresh browser prototype based on `Beachside Finish Line Race.png`: a colorful third-person arcade racing view, with two team cars sharing a straight beachside road and a finish arch in the distance. Both teams coordinate their players' taps to accelerate and can compete for short-lived power-ups.

## Run it

No dependencies or build step are required:

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000> and select **Start Race**. Press **Enter** to start or restart.

## Prototype controls

- **Blue movement:** A, S, D, F (one key for each teammate)
- **Red movement:** J, K, L, ; (one key for each teammate)
- **Blue power-up votes:** Q = Boost, W = Skid
- **Red power-up votes:** O = Boost, P = Skid

Movement is counted in 850 ms coordination windows: all four players advance two units, three advance one, and two or fewer do not move. Power-ups appear briefly and require three team votes. This is a local keyboard prototype, not online multiplayer.

See [`GAME_IDEA.md`](GAME_IDEA.md) for the design baseline and open questions.
