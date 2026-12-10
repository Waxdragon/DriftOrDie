# Carnival scene foley: final audio for all four approaches

## The scene

Sunny late afternoon at a small fairground. Behind the painted ticket booth a pony ride walks in slow circles on packed dirt, bridles jingling, one pony snorting while a foal whinnies from the stall. Children run between the stalls on gravel, laughing and shouting, one tugging a balloon that squeaks and pops. A wooden carousel creaks as it turns. A ticket-stall bell dings. A soft breeze flutters the canvas flags over a murmuring crowd.

## What is here

Four folders, one per approach, each holding the same 12 sounds plus a layered scene mix:

| Folder | Approach |
| --- | --- |
| `1-code-gdscript/` | Synthesized from scratch in GDScript (oscillators, formant voices, filtered noise). No recordings. |
| `2-ai/` | OpenRouter `google/lyria-3-clip-preview`, one call per sound, cropped. A **music** model, so expect weak, music-like results. |
| `3-real-recording/` | CC0 recordings (OpenGameArt) cropped, layered and re-pitched where needed. |
| `4-real-plus-code-mix/` | The recording layer (60 %) blended with the GDScript layer (40 %). |

All files are WAV, 48 kHz, 16-bit. Each sound is level-matched to the same target across approaches. `scene-mix.wav` (24 s, stereo) places the sounds on a timeline: crowd, wind, carousel, pony trot and distant kids as beds, with laughter, whinny, snort, jingle, balloon pop, bells and running footsteps as events, panned left/right. Each approach's mix is built only from its own sounds, at -24 LUFS.

## The 12 sounds

| Sound | Kind | Length | Real-recording source (all CC0) |
| --- | --- | --- | --- |
| `pony_trot` | loop | 4 s code / 3.5 s others | OpenGameArt 'Horse Trotting' (KobatoGames), CC0 |
| `horse_whinny` | one-shot | 1.7 s | OpenGameArt 'Baby Animals - Sounds Pack' (MedicineStorm), CC0 |
| `horse_snort` | one-shot | 0.9 s | OpenGameArt '80 CC0 creature SFX' (Chasersgaming), CC0 (a creature breath, not a recorded horse) |
| `bridle_jingle` | one-shot | 1.3 s | OpenGameArt '100 CC0 metal and wood SFX' (Barina), CC0 (key bunches standing in for harness rings) |
| `carousel_creak` | loop | 4 s code / 3.5 s others | OpenGameArt 'Tree Creaking', CC0 (wood creak standing in for the carousel) |
| `kids_laughter` | one-shot | 4 s | OpenGameArt 'Group giggling', CC0 |
| `kids_chatter` | one-shot | 4 s | OpenGameArt 'Children voices' (2DPIXX), CC0 |
| `kids_running` | one-shot | 3 s | OpenGameArt 'Different steps on wood, stone, leaves, gravel and mud' (qubodup), CC0; one gravel step re-pitched and repeated |
| `balloon_squeak_pop` | one-shot | 2.2 s | OpenGameArt 'Balloon Sounds', CC0 |
| `stall_bell` | one-shot | 1.4 s | OpenGameArt 'Rotating Bicycle Bell' (2DPIXX), CC0 |
| `crowd_ambience` | loop | 7.5 s | OpenGameArt 'Crowd Shouting/Speaking Ambience', CC0 |
| `wind_flags` | loop | 5.5 s | OpenGameArt 'Mild Wind Background Noise', CC0 |

Loops are cross-faded (0.5 s) so they repeat without a click, which makes most of them 0.5 s shorter than the nominal length. The GDScript pony trot and carousel are periodic by design, so they keep the full 4 s.

## Honest limits

- Nobody has listened to these yet. I checked spectrograms, levels and loops only, so treat all four as first drafts.
- **AI:** Lyria is a music generator. Its results often come back as rhythmic or tonal material instead of a clean field recording. The crop point was picked automatically.
- **Real recording gaps:** OpenGameArt has no CC0 recording of a horse snort, harness jingle or carousel. Stand-ins are a creature breath, key bunches and a tree creak. The whinny is a baby-animal pack whinny. The kids' voices are fairly generic.
- **Code approach:** voices (laughter, chatter, whinny) are formant synthesis, so they sound clearly synthetic. Non-voice sounds like the trot, bell, jingle and footsteps will be more convincing.
- Sources, licenses and the AI prompts live in `experiments/foley/carnival_foley.json`. AI cost for this round was $0.48 (12 sounds at about $0.04). Several calls failed with a provider "invalid argument" error and were retried unchanged until they succeeded.

## Rebuild

```
godot --headless --path . --script res://experiments/foley/foley_gdscript.gd
python3 experiments/foley/generate_foley_ai.py     # only fills missing raw files; costs money
python3 experiments/foley/build_foley.py
```
