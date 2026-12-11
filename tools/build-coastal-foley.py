#!/usr/bin/env python3
"""Build the Coastal Cup foley comparison. Requires NumPy, SciPy and FFmpeg."""
import argparse
import json
import re
import subprocess as sp
import urllib.request
import wave
import zipfile
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
RATE = 48000
SOURCES = json.loads((ROOT / 'tools/coastal-foley-sources.json').read_text())
# Final lengths (after crossfade), matched RMS targets, and loop crossfade lengths.
CUES = {
    'engine-loop': (.60, -18, .065), 'garage-rev': (1.48, -19, 0),
    'coastal-wind': (4, -26, .5), 'surf': (3, -25, .5), 'rain': (4, -26, .5),
    'lane-swish': (.26, -22, 0), 'nitro': (.50, -19, 0), 'gear-shift': (.22, -22, 0),
    'menu-select': (.16, -24, 0), 'grid': (1.35, -21, 0), 'lap': (.44, -21, 0), 'finish': (.93, -20, 0),
}
STEADY_STEREO = {'coastal-wind', 'surf', 'rain'}
RNG = np.random.default_rng(4216)


def seconds(n):
    return np.arange(round(n * RATE)) / RATE


def decode(asset, stereo, filters=None, offset=None, duration=None):
    cmd = ['ffmpeg', '-v', 'error']
    if offset is not None:
        cmd += ['-ss', str(offset)]
    cmd += ['-i', str(asset)]
    if filters:
        cmd += ['-af', filters]
    if duration is not None:
        cmd += ['-t', str(duration)]
    out = sp.check_output(cmd + ['-ar', str(RATE), '-ac', '2' if stereo else '1', '-f', 'f32le', '-'])
    return np.frombuffer(out, dtype='<f4').reshape(-1, 2 if stereo else 1).astype(float)


def write(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), 'wb') as w:
        w.setparams((x.shape[1], 2, RATE, len(x), 'NONE', 'not compressed'))
        w.writeframes(np.rint(np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], fs=RATE, btype='bandpass', output='sos'), x, axis=0)


def noise(t, lo, hi):
    return band(RNG.standard_normal(len(t)), lo, hi)


def tone(t, hz):
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(hz, t.shape)) / RATE)


def burst(t, start, duration, hz, decay=3, fall=1):
    u = np.maximum(0, t - start)
    envelope = (t >= start) * (u < duration) * np.minimum(u / .008, 1) * np.exp(-decay * u / duration)
    envelope *= np.clip((duration-u)/.025, 0, 1)
    phase = 2 * np.pi * hz * (u + (fall - 1) * u**2 / (2 * duration))
    return envelope * (np.sin(phase) + .15 * np.sin(phase * 2))


def synth(key, t):
    if key in ('engine-loop', 'garage-rev'):
        hz = np.full_like(t, 60.) if key == 'engine-loop' else np.interp(t, [0,.16,.46,.58,.75,1.10,1.47], [50,62,135,91,145,104,56])
        phase = 2 * np.pi * np.cumsum(hz) / RATE
        harmonics = sum(a * np.sin(i * phase + .27 * i) for i, a in enumerate([0,.75,.47,.38,.13,.21,.075,.09,.025,.06]) if i)
        return ((harmonics + .19 * np.sin(phase*.5)) * (.88+.12*np.sin(phase*.5)) + noise(t,70,580)*.19)[:, None]
    if key in STEADY_STEREO:
        lo, hi = {'coastal-wind':(95,880),'surf':(130,2200),'rain':(450,6800)}[key]
        swell = {'coastal-wind': .76+.19*np.sin(t*1.8)+.06*np.sin(t*4.2),
                 'surf': .35+.65*np.sin(np.pi*np.clip(t/t[-1],0,1))**2,
                 'rain': .85+.12*np.sin(t*1.22)}[key]
        centre = noise(t,lo,hi) + .22 * noise(t,max(50,lo//2),lo*2)
        return np.stack([(centre+.39*noise(t,lo,hi))*swell for _ in range(2)],axis=1)
    x = np.clip(t / t[-1], 0, 1)
    if key == 'lane-swish': y = noise(t,370,3100) * np.sin(np.pi*x)**1.6
    elif key == 'nitro': y = (noise(t,290,5300) + .38*tone(t,120+1180*x**1.7)) * np.interp(x,[0,.12,.38,1],[0,.82,1,0])
    elif key == 'gear-shift': y = burst(t,0,.12,170,5,.65) + .42*burst(t,.047,.16,330,7,.72) + .3*noise(t,480,4200)*np.exp(-x*15)
    else:
        patterns = {'menu-select': [(0,.12,935)], 'grid': [(0,.13,440),(.41,.13,440),(.82,.43,880)],
                    'lap': [(0,.19,660),(.10,.27,880)], 'finish': [(0,.22,523),(.15,.24,660),(.30,.26,784),(.47,.44,1047),(.48,.36,660)]}
        y = sum(burst(t, start, length, hz) for start, length, hz in patterns[key])
    return y[:, None]


def source_asset(info, cache):
    asset = cache / info['file']
    if not asset.is_file():
        url = info.get('url', 'https://opengameart.org/sites/default/files/' + info['file'])
        with urllib.request.urlopen(url, timeout=45) as response:
            asset.write_bytes(response.read())
    if 'member' in info:
        with zipfile.ZipFile(asset) as pack:
            member = next(name for name in pack.namelist() if Path(name).name == info['member'])
            target = cache / info['member']
            target.write_bytes(pack.read(member))
            return target
    return asset


def recorded(key, cache, duration):
    # These edits are deliberately small and documented: trim, EQ, and shorten the 4-second countdown.
    offsets = {'garage-rev': .32, 'coastal-wind': 3, 'surf': .13, 'rain': 7, 'lane-swish': .75}
    filters = {'engine-loop':'highpass=f=29,lowpass=f=2800', 'garage-rev':'highpass=f=50,lowpass=f=3600',
               'coastal-wind':'highpass=f=95,lowpass=f=1250', 'surf':'highpass=f=75,lowpass=f=3600',
               'rain':'highpass=f=165,lowpass=f=6300', 'lane-swish':'atempo=1.75,highpass=f=190',
               'grid':'atempo=2,atempo=1.4', 'gear-shift':'highpass=f=100', 'nitro':'highpass=f=115'}
    return decode(source_asset(SOURCES[key], cache), key in STEADY_STEREO,
                  filters.get(key), offsets.get(key), duration)


def shape(x, length, overlap, key):
    n, tail = round(length * RATE), round(overlap * RATE)
    if key == 'engine-loop' and len(x) < n + tail and len(x) > n + tail - 32:
        x = np.pad(x, ((0, n+tail-len(x)), (0, 0)), mode='wrap')
    x = np.pad(x[:n + tail], ((0, max(0, n + tail - len(x))), (0, 0)))
    x -= np.mean(x, axis=0)
    if tail:
        blend = (.5-.5*np.cos(np.linspace(0,np.pi,tail)))[:, None]
        return np.concatenate((x[tail:n], x[n:] * (1-blend) + x[:tail]*blend))
    # Keep short effects clean at the boundaries (and leave counted stinger timing intact).
    a = min(n//5, round(.009 * RATE))
    b = min(n//4, round((.13 if key == 'garage-rev' else .035) * RATE))
    x[:a] *= np.linspace(0, 1, a)[:, None]
    x[-b:] *= np.linspace(1, 0, b)[:, None]
    return x


def rms(x):
    return max(1e-9, np.sqrt(np.mean(np.square(x))))


def match(x, db):
    return x * (10 ** (db / 20) / rms(x))


def stereo(x, pan=0):
    return x if x.shape[1] == 2 else np.hstack((x * np.sqrt((1-pan)/2), x * np.sqrt((1+pan)/2)))


def scene_mix(directory, clips):
    mix = np.zeros((24 * RATE, 2))
    t = seconds(24)
    # Grid -> pull away -> pass the shoreline -> rain moving in -> lap/Nitro -> finish.
    beds = {'coastal-wind': (-9,[.7,.75,.95,.95,.53]), 'surf': (-8,[1,.8,1,.5,.35]),
            'rain': (-7,[0,0,.10,.8,.78]), 'engine-loop': (-9,[.25,.78,.92,.92,.20])}
    for name,(level,gains) in beds.items():
        clip = stereo(clips[name], .12 if name == 'surf' else 0)
        pos = np.cumsum(np.interp(t,[0,5,10,18,24],[.75,1.09,1.40,1.66,.88]) if name == 'engine-loop' else np.ones_like(t))-1
        pos %= len(clip); sample = np.floor(pos).astype(int); frac = (pos-sample)[:,None]
        bed = clip[sample]*(1-frac)+clip[(sample+1)%len(clip)]*frac
        mix += bed * np.interp(t,[0,5,10,18,24],gains)[:,None] * 10**(level/20)
    for when,name,pan in [(0.35,'menu-select',0),(1.0,'grid',0),(3.0,'garage-rev',-.10),
                          (6.6,'gear-shift',0),(8.4,'lane-swish',-.66),(11.2,'lap',0),(13.0,'nitro',.12),
                          (15.8,'lane-swish',.66),(18.5,'gear-shift',0),(22.2,'finish',0)]:
        clip = stereo(clips[name], pan); start = round(when * RATE)
        mix[start:start+len(clip)] += clip
    mix *= np.minimum(1,np.minimum(t/.18,(24-t)/.48))[:,None]
    draft = directory / 'scene-mix-draft.wav'
    write(draft, mix / max(1, np.max(np.abs(mix))/.85))
    result = sp.run(['ffmpeg','-hide_banner','-i',str(draft),'-af','loudnorm=I=-24:TP=-2:LRA=9:print_format=json','-f','null','-'], capture_output=True, text=True, check=True)
    stats = json.loads(re.search(r'\{\s*"input_i".*?\}', result.stderr, re.S)[0])
    opts = ':'.join(f'measured_{k}={stats["input_"+k]}' for k in ('i','tp','lra','thresh'))
    sp.run(['ffmpeg','-v','error','-y','-i',str(draft),'-af',f'loudnorm=I=-24:TP=-2:LRA=9:{opts}:offset={stats["target_offset"]}:linear=true','-ar',str(RATE),'-c:a','pcm_s16le',str(directory/'scene-mix.wav')],check=True)
    draft.unlink()


def menu_throttle(cache):
    asset = source_asset(SOURCES['menu-throttle'], cache)
    output = ROOT / 'media/coastal-foley/menu/lotus-throttle.mp3'
    output.parent.mkdir(parents=True, exist_ok=True)
    sp.run(['ffmpeg', '-v', 'error', '-y', '-ss', '16.34', '-i', str(asset), '-t', '2.20',
            '-af', 'highpass=f=42,bass=g=1.5:f=110,volume=4dB,alimiter=limit=0.77:level=false:latency=1,'
                   'afade=t=in:st=0:d=0.04,afade=t=out:st=1.94:d=0.26',
            '-ar', str(RATE), '-ac', '1', '-b:a', '128k', str(output)], check=True)
    print('menu: recorded Lotus Elise throttle preview', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path('/tmp/coastal-foley-source'))
    parser.add_argument('--menu-rev-only', action='store_true', help='Rebuild just the live Garage/Cars rev.')
    parser.add_argument('--ai-raw', type=Path, help='Optional reviewed/cropped input WAVs named by cue; needs all 12 to build the AI comparison.')
    args = parser.parse_args()
    if args.ai_raw:
        missing = [cue for cue in CUES if not (args.ai_raw / f'{cue}.wav').is_file()]
        if missing: parser.error('Missing AI source WAVs: ' + ', '.join(missing))
    args.cache.mkdir(parents=True, exist_ok=True)
    menu_throttle(args.cache)
    if args.menu_rev_only:
        return
    packs = {name:{} for name in ('1-code','3-real-recording','4-real-plus-code-mix')}
    if args.ai_raw: packs['2-ai'] = {}
    for key, (length, target_db, overlap) in CUES.items():
        t = seconds(length + overlap)
        code = match(shape(synth(key,t),length,overlap,key),target_db)
        real = match(shape(recorded(key,args.cache,length+overlap),length,overlap,key),target_db)
        hybrid = .60*real+.40*code
        versions = [code, real, match(hybrid,target_db)]
        if args.ai_raw:
            raw = decode(args.ai_raw/f'{key}.wav',key in STEADY_STEREO,duration=length+overlap)
            versions.append(match(shape(raw,length,overlap,key),target_db))
        # Use the same RMS target for all versions, lowering it together if a peak needs headroom.
        limit = min(1, .71/max(np.max(np.abs(v)) for v in versions))
        for (name, clips), audio in zip(packs.items(), versions):
            clips[key] = audio * limit
            write(ROOT/'media/coastal-foley'/name/f'{key}.wav', clips[key])
    for name, clips in packs.items():
        scene_mix(ROOT/'media/coastal-foley'/name, clips)
        print(f'{name}: {len(clips)} cues and 24-second scene mix', flush=True)


if __name__ == '__main__':
    main()
