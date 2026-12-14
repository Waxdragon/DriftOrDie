# Coastal Cup foley

This adapts the production workflow in [the supplied carnival foley reference](../README.md) to a late-afternoon race along the coast. The game uses the hybrid pack for racing. Garage and Cars use separate, vehicle-specific preview recordings. The comparison mixes are for listening only and never load in-game.

## Live Garage and Cars throttle

[`lotus-throttle.mp3`](menu/lotus-throttle.mp3) is a 2.20-second excerpt of [Lotus Elise start rev idle.aif](https://freesound.org/people/victormalloy/sounds/113205/) by **victormalloy** on Freesound, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The excerpt preserves the real throttle rise and release to idle. It was trimmed, lightly EQ’d and faded, with no synthesized layer. It is unchanged and still plays for the default **Ocean GT**.

The other cars have their own excerpts. The four Garage GTs are fictional, so their recordings are chosen for distinct engine characters. The 288 GTO and R35 GT3 are close substitutes, not recordings of those exact models. The F40 clip is of an F40, not a verified recording of the LB Works build. No claim is made that these are factory exhausts.

All new excerpts are under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The links below give the credited original recordings. Sources were obtained from Wikimedia Commons; the original uploads' Creative Commons reuse labels were also checked. Each excerpt was trimmed, downmixed to mono, filtered, faded, and level-adjusted; the 288 GTO excerpt was also slowed slightly. The [source manifest](../../tools/showroom-rev-sources.json) lists the Commons pages, exact source URLs, checksums, and edits.

| Car | Preview | Source / credit |
| --- | --- | --- |
| Lamborghini Aventador SV | [Listen](menu/aventador-sv.mp3) | [Lamborghini Aventador SV](https://www.youtube.com/watch?v=qll6WBfaXvM) — Erwin Lindsen |
| Ferrari Roma | [Listen](menu/ferrari-roma.mp3) | [Ferrari Roma Start Up Sound and Acceleration](https://www.youtube.com/watch?v=Rs9bRm4e3YE) — Hungarian Supercar Spotters |
| LB Works Ferrari F40 | [Listen](menu/ferrari-f40.mp3) | [Ferrari F40 – Burnout and Sounds](https://www.youtube.com/watch?v=yfF5gtwxBzY) — Car Trends |
| Ferrari 288 GTO | [Listen](menu/ferrari-288-gto.mp3) | A different excerpt of Car Trends’ [F40 recording](https://www.youtube.com/watch?v=yfF5gtwxBzY), used as a related twin-turbo V8 |
| Nissan GT-R GT3 | [Listen](menu/nissan-gtr-gt3.mp3) | [Road-going R35 GT-R with Fi Exhaust](https://www.youtube.com/watch?v=FC-YlgfD7sc) — FiExhaust |
| Sunset GT | [Listen](menu/sunset-gt.mp3) | [Ford Mustang GT V8](https://www.youtube.com/watch?v=2ceiDjGgpI8) — Cestni dirkač |
| Emerald GT | [Listen](menu/emerald-gt.mp3) | [Subaru Impreza STI with A.R.T. Titanium exhaust](https://www.youtube.com/watch?v=7c4BSSRq3bo) — Great Explorer |
| Orange GT | [Listen](menu/orange-gt.mp3) | [Honda Civic Type R FN2](https://www.youtube.com/watch?v=qxhgUfPQ4Cc) — Vigor |
| Purple GT | [Listen](menu/purple-gt.mp3) | [Porsche 911 GT3 RS](https://www.youtube.com/watch?v=otznJ2rBoks) — Automotion Media |

## Comparison packs

| Approach | 24-second stereo comparison |
| --- | --- |
| `1-code` | [Code-only scene](1-code/scene-mix.wav). Deterministic oscillators, filtered noise and envelopes; Python for WAV export and Web Audio for the live fallback rather than GDScript. |
| `2-ai` | Not delivered. OpenRouter returned HTTP 401 (`User not found`) for Lyria. No placeholders are labeled as AI. Per-cue prompts are in [`tools/coastal-foley-sources.json`](../../tools/coastal-foley-sources.json). |
| `3-real-recording` | [Source-sample scene](3-real-recording/scene-mix.wav). CC0 recordings and existing CC0 arcade cues, cropped and processed. |
| `4-real-plus-code-mix` | [Hybrid scene](4-real-plus-code-mix/scene-mix.wav). A 60% source-sample / 40% code blend before final leveling. |

## Cues and credits

The comparison and race-pack sources below are **CC0** on OpenGameArt. The precise download filenames are in the [source manifest](../../tools/coastal-foley-sources.json).

| Cue | WAV length | Source for the sample layer |
| --- | ---: | --- |
| `engine-loop` | 0.60 s, loop | [Racing Car Engine Sound Loops](https://opengameart.org/content/racing-car-engine-sound-loops), domasx2, based on a public-domain pdsounds.org recording |
| `garage-rev` | 1.48 s | [Car Acceleration](https://opengameart.org/content/car-acceleration), mikeask; a voice impression, retained only in the comparison packs |
| `coastal-wind` | 4.00 s, loop | [Mild Wind Background Noise](https://opengameart.org/content/mild-wind-background-noise), Bashar3A |
| `surf` | 3.00 s, loop | [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves), jasinski, packaged by qubodup |
| `rain` | 4.00 s, loop | [amb rain loop 1](https://opengameart.org/content/amb-rain-loop-1), Kresiek The Furry |
| `lane-swish` | 0.26 s | [Short Wind Sound](https://opengameart.org/content/short-wind-sound), remaxim; sped up and cropped for lane changes |
| `nitro` | 0.50 s | [Boost or Launch or Thruster sound effect](https://opengameart.org/content/boost-or-launch-or-thruster-sound-effect), EZduzziteh; designed effect, not a car recording |
| `gear-shift` | 0.22 s | [Car Sound Effects Pack (Low Quality)](https://opengameart.org/content/car-sound-effects-pack-low-quality), GGBotNet; cropped parking-brake sound stands in for a shift |
| `menu-select` | 0.16 s | [Interface Sounds](https://opengameart.org/content/interface-sounds), Kenney |
| `grid` | 1.35 s | [Race start countdown](https://opengameart.org/content/race-start-countdown), kheetor; shortened while retaining pitch |
| `lap` | 0.44 s | [Interface Sounds](https://opengameart.org/content/interface-sounds), Kenney |
| `finish` | 0.93 s | [Interface Sounds](https://opengameart.org/content/interface-sounds), Kenney |

WAVs are 48 kHz, 16-bit PCM; short cues and the engine are mono, ambience and mixes are stereo. Each cue is RMS-matched across approaches. The atmosphere beds use 0.5-second crossfades; the short engine loop uses 65 ms. The 24-second comparison mixes target −24 LUFS and use only cues from their own folder. Mix timeline: grid, pull away, coast, rain, lap, nitro and finish. These are first-pass mixes; measurements do not replace a listening pass.

In the game, the engine pitch and tone follow speed, gear and throttle. Wind increases with speed; surf stays low; rain is only audible when selected. Garage/Cars play the selected car's preview on selection or **Rev Engine**. Master, Engine, Effects and mute still work. Missing or slow samples never delay starting or driving; synthesized previews, engine and action sounds remain available.

## Rebuild

From the project root, with Python (NumPy and SciPy) and FFmpeg:

```sh
python3 tools/build-coastal-foley.py
# Rebuild the original Ocean GT clip:
python3 tools/build-coastal-foley.py --menu-rev-only
# Rebuild the other showroom and Garage previews (stdlib Python and FFmpeg only):
python3 tools/build-showroom-revs.py
```

Sources are cached under `/tmp/coastal-foley-source` by default. When an AI provider is available, use the `description` for each cue in the manifest, trim and review the twelve raw WAVs, then pass `--ai-raw /path/to/reviewed-wavs` to build the additional comparison set. The build script does not make paid model requests.
