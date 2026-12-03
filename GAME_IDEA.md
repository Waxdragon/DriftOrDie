# Beachside Finish Line Race

A cooperative-competitive multiplayer racing game: two teams share one beachside race, and each team must coordinate its players' inputs to move its car.

![Visual direction for the beachside race](Beachside%20Finish%20Line%20Race.png)

## Core concept

- Two teams race side by side on the same straight course, with both cars visible.
- The first prototype uses **4 players per team** (4v4).
- Every player contributes a synchronized tap to operate their team's car.
- Teams communicate and decide when to move and how to respond to their opponent.
- The race has a finish line and a short match timer.

## Baseline movement rule

Inputs are grouped into short timing windows (a “beat”):

- **4 of 4 players tap:** advance 2 race units.
- **3 of 4 players tap:** advance 1 race unit.
- **0–2 players tap:** no movement.

The meeting transcript contains a contradictory line at 05:45 suggesting a full team tap makes the car go backward. This prototype interprets that as a transcription error and uses the forward movement rule above. Confirm with the mentor before treating this as final design.

## Power-ups

After the basic race works, short power-up events add another layer of team coordination:

- A drop appears for about 3 seconds.
- Teams vote for **Boost** or **Skid**; at least 3 of 4 teammates must agree.
- **Boost** advances the team's car; **Skid** slows the opposing car.
- Later, power-ups could be collected and saved for strategic use rather than applied immediately.

## First playable prototype

The current browser prototype is a fresh implementation guided by `Beachside Finish Line Race.png`:

- Perspective chase-camera style beach roadway, ocean, city skyline, palms, roadside barriers, and a checkered finish arch
- Blue and red cars shown together on the same road, with team and timer HUDs
- A 45-second race and a 40-unit finish line
- Individual keyboard inputs representing the eight players
- An 850 ms coordination beat and the movement thresholds above
- Timed team-vote power-ups
- Win, timeout, and tie outcomes

### Controls

| Team | Player movement keys | Boost vote | Skid vote |
|---|---|---|---|
| Blue | A, S, D, F | Q | W |
| Red | J, K, L, ; | O | P |

During an active power-up, three simulated players can vote using the matching team key, or players can click the vote buttons repeatedly. The keyboard setup is for local prototyping; online multiplayer and real player identity are not implemented yet.

## Development direction

1. Playtest and tune the basic simultaneous-input mechanic.
2. Gather mentor/user feedback on pace, teamwork, and whether the rule is clear.
3. Add player names and action attribution.
4. Add saved power-ups and more strategic effects.
5. Decide on online networking and match flow after the core loop is validated.

## Open design questions

- Is 4v4 the intended fixed team size, or should team size be configurable?
- Does full-team input definitely move the car forward by two units? (The transcript has one contradictory line.)
- Should power-ups trigger automatically or be stored for later use?
- How should ties and simultaneous finish-line crossings be handled?

## Reference materials

- `Beachside Finish Line Race.png` — visual target for the beach setting, two team HUDs, timer, and finish-line presentation.
- `Meeting in Collab-20261118_144414-english-transcript.md` — discussion informing the team-synchronized car movement and power-up direction.
- `Meeting in Collab-20261118_144414-action-points.md` — meeting summary and unresolved design questions.
