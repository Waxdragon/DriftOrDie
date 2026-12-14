#!/usr/bin/env python3
"""Build the short, licensed car previews. Does not modify the default Lotus clip."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MENU = ROOT / 'media/coastal-foley/menu'
SOURCES = ROOT / 'tools/showroom-rev-sources.json'
MAX_BYTES = 16 * 1024 * 1024
SAMPLE_RATE = 44_100


def get_source(spec, cache):
    sha = spec['sha256']
    path = cache / sha
    if not path.exists():
        request = Request(spec['url'], headers={
            'User-Agent': 'DriftOrDie/1.0 (https://github.com/Waxdragon/DriftOrDie; documented audio asset build)'
        })
        with urlopen(request, timeout=30) as response:
            data = response.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES or hashlib.sha256(data).hexdigest() != sha:
            raise ValueError(f"Source has changed: {spec['pageUrl']}")
        path.write_bytes(data)
    elif hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f'Cached source checksum mismatch: {path}')
    return path


def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-nostats', '-y', *map(str, args)],
                          capture_output=True, text=True, check=True).stderr


def build(spec, source, output, scratch):
    rate = spec.get('rate', 1)
    length = (spec['end'] - spec['start']) / rate
    lowpass = spec.get('lowpass', 11_000)
    filters = [f'aresample={SAMPLE_RATE}', 'highpass=f=48', f'lowpass=f={lowpass}']
    if rate != 1:
        filters.extend([f'asetrate={round(SAMPLE_RATE * rate)}', f'aresample={SAMPLE_RATE}'])
    filters.extend(['afade=t=in:d=0.075:curve=qsin', f'afade=t=out:st={length - .38:.4f}:d=0.38:curve=qsin'])
    temp = scratch / 'excerpt.wav'
    ffmpeg('-ss', spec['start'], '-i', source, '-t', f'{length:.4f}', '-af', ','.join(filters),
           '-ac', 1, '-ar', SAMPLE_RATE, '-c:a', 'pcm_f32le', temp)
    log = ffmpeg('-i', temp, '-af', 'loudnorm=print_format=json', '-f', 'null', '-')
    stats = json.loads(re.search(r'\{\s*"input_i".*?\}', log, re.S).group())
    # Bring the quieter recordings forward while limiting only the loudest transients.
    # Cap peak reduction at 4 dB and leave about 3 dB of headroom for MP3 encoding.
    gain = min(-15.5 - float(stats['input_i']), 1 - float(stats['input_tp']))
    ffmpeg('-i', temp, '-map_metadata', '-1', '-af',
           f'volume={gain:.4f}dB,alimiter=limit=0.708:attack=5:release=60:level=0:latency=1',
           '-c:a', 'libmp3lame', '-b:a', '96k',
           '-metadata', f"title={spec['vehicle']} — edited engine excerpt",
           '-metadata', f"artist={spec['author']}",
           '-metadata', f"copyright={spec['license']} {spec['licenseUrl']}",
           '-metadata', f"comment=Original: {spec['originalUrl']}", output)
    print(f"{output.name}: {length:.2f}s, gain {gain:+.1f} dB")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path('/tmp/coastal-rev-source'))
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as scratch:
        for spec in json.loads(SOURCES.read_text()).values():
            build(spec, get_source(spec, args.cache), MENU / spec['asset'], Path(scratch))


if __name__ == '__main__':
    main()
