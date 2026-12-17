#!/usr/bin/env python3
"""Dependency-free static game and private, two-seat Coastal Duel lobbies."""
import argparse
import json
import re
import secrets
import threading
import time
from dataclasses import dataclass, field
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
CODE = re.compile(f'[{ALPHABET}]{{8}}')
LEASE_MS = 20_000
COUNTDOWN_MS = 5_000
RACE_MS = 100_000
MAX_ROOMS = 80
MAX_BODY = 1536
# Progress is a fraction of the ~1,236 m loop. Stock nitro stays below 90 m/s.
MAX_PROGRESS_PER_MS = .000075
# Appearance is cosmetic only; keep these in step with the Garage, showroom, and Shop catalogs.
LOOK_CARS = set('blue red green orange purple lambo ferrari288 roma worksFerrari'.split())
LOOK_PAINTS = {'factory', 'marina', 'gold', 'studio'}
LOOK_FLAMES = {'blue', 'amber', 'violet', 'mint'}
LOOK_RIMS = {'stock', 'black', 'gold', 'bronze', 'white', 'red', 'teal'}
LOOK_LIVERY = dict(base={'ocean', 'sunset', 'emerald', 'tangerine', 'violet', 'pearl', 'graphite', 'teal'},
                   stripe={'ivory', 'gold', 'black', 'red', 'aqua', 'white'},
                   style={'twin', 'center', 'split', 'checker', 'fade', 'plain'})
DEFAULT_LOOK = dict(car='red', paint='factory', number=27, flame='blue', rims='stock', livery=None)
FILES = set('index.html style.css menu.css game.js settings.js audio.js circuit.js showroom.js '
            'shop.js customs-paint.js multiplayer.js rival.js ghost.js duel-sync.js race-look.js precipitation.js README.md map.osm '
            'lamborghini_aventador_sv_police_dubai.glb ferrari_288_gto.glb 2020_ferrari_roma.glb '
            'lb-works_ferrari_f40_-__free.glb nissan_r35_gt3_from_gran_turismo.glb'.split())


class DuelError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


@dataclass
class Racer:
    seat: int
    seen: int
    token: str = field(default_factory=lambda: secrets.token_urlsafe(24))
    ready: bool = False
    sample: dict = field(default_factory=dict)
    look: dict = field(default_factory=lambda: dict(DEFAULT_LOOK))

    def grid(self, start):
        self.ready = False
        self.sample = dict(p=0, line=1 - self.seat, speed=0, at=start, t=0)


@dataclass
class Room:
    host: Racer
    guest: Racer | None = None
    phase: str = 'lobby'
    round: int = 0
    start: int = 0
    winner: int | None = None
    reason: str = ''

    def racers(self):
        return [p for p in (self.host, self.guest) if p is not None]

    def end(self, reason, winner=None):
        self.phase, self.reason, self.winner = 'result', reason, winner
        for racer in self.racers():
            racer.ready = False

    def release_guest(self):
        self.guest = None
        self.host.ready = False
        if self.phase in ('countdown', 'race'):
            self.end('left')
        elif self.phase == 'result':
            self.phase = 'lobby'

    def tick(self, now):
        if self.guest and now - self.guest.seen > LEASE_MS:
            self.release_guest()
        if self.phase == 'countdown' and now >= self.start:
            self.phase = 'race'
        if self.phase == 'race' and now >= self.start + RACE_MS:
            self.end('timeout')

    def snapshot(self, code, me, now):
        peer = self.guest if me is self.host else self.host
        return dict(code=code, seat=me.seat, phase=self.phase, round=self.round, now=now,
                    start=self.start, winner=self.winner, reason=self.reason, ready=me.ready,
                    peer=None if peer is None else dict(ready=peer.ready, look=peer.look, **peer.sample))


def clean_look(value):
    """Return a validated appearance, or None so a bad cosmetic never blocks racing."""
    if not isinstance(value, dict):
        return None
    car, paint, number_, flame = (value.get(key) for key in ('car', 'paint', 'number', 'flame'))
    rims = value.get('rims', 'stock')
    livery = value.get('livery')
    if paint == 'studio':
        if not isinstance(livery, dict) or any(livery.get(key) not in allowed for key, allowed in LOOK_LIVERY.items()):
            return None
        livery = {key: livery[key] for key in LOOK_LIVERY}
    else:
        livery = None
    if car in LOOK_CARS and paint in LOOK_PAINTS and flame in LOOK_FLAMES and rims in LOOK_RIMS \
            and type(number_) is int and 0 <= number_ <= 99:
        return dict(car=car, paint=paint, number=number_, flame=flame, rims=rims, livery=livery)
    return None


def number(value, low, high):
    if type(value) not in (float, int) or not low <= value <= high:
        raise DuelError(400, 'Invalid race position.')
    return value


class Duels:
    def __init__(self):
        self.rooms = {}
        self.lock = threading.Lock()

    def act(self, data, now=None):
        with self.lock:
            # A monotonic clock keeps countdowns and leases independent of clock adjustments.
            now = time.monotonic_ns() // 1_000_000 if now is None else now
            for code, room in list(self.rooms.items()):
                if now - room.host.seen > LEASE_MS:
                    del self.rooms[code]
                else:
                    room.tick(now)
            return self._act(data, now)

    def _act(self, data, now):
        action, code = data.get('action'), data.get('code', '')
        if action == 'create':
            if len(self.rooms) >= MAX_ROOMS:
                raise DuelError(503, 'All lobby slots are busy. Try again shortly.')
            while True:
                code = ''.join(secrets.choice(ALPHABET) for _ in range(8))
                if code not in self.rooms:
                    break
            room = self.rooms[code] = Room(Racer(0, now))
            return dict(token=room.host.token, **room.snapshot(code, room.host, now))
        if not isinstance(code, str) or not CODE.fullmatch(code):
            raise DuelError(400, 'Enter a valid 8-character room code.')
        room = self.rooms.get(code)
        if not room:
            raise DuelError(410, 'This lobby closed or expired. Ask your friend for a new invite.')
        if action == 'join':
            if room.guest:
                raise DuelError(409, 'This lobby already has two drivers.')
            if room.phase == 'result':
                room.phase = 'lobby'
            room.guest = Racer(1, now)
            room.host.ready = False
            return dict(token=room.guest.token, **room.snapshot(code, room.guest, now))
        token = data.get('token')
        # Keep seat credentials private; an invite code is only permission to join an empty seat.
        me = next((p for p in room.racers() if isinstance(token, str) and token.isascii()
                   and secrets.compare_digest(token, p.token)), None)
        if me is None:
            raise DuelError(410, 'Your lobby seat expired. Join again with a new invite if needed.')
        me.seen = now
        look = clean_look(data.get('look'))
        if look:
            me.look = look
        if action == 'leave':
            if me is room.host:
                del self.rooms[code]
            else:
                room.release_guest()
            return {}
        if action == 'ready':
            if room.phase not in ('lobby', 'result') or not room.guest:
                raise DuelError(409, 'Wait for both drivers to be in the lobby.')
            me.ready = data.get('ready') is True
        elif action == 'start':
            if me is not room.host or not room.guest or not all(p.ready for p in room.racers()) or room.phase not in ('lobby', 'result'):
                raise DuelError(409, 'The host can start when both drivers are ready.')
            room.phase, room.start, room.winner, room.reason = 'countdown', now + COUNTDOWN_MS, None, ''
            room.round += 1
            for racer in room.racers():
                racer.grid(room.start)
        elif action == 'poll':
            sample = data.get('car')
            if sample is not None and room.phase == 'race' and data.get('round') == room.round:
                if not isinstance(sample, dict):
                    raise DuelError(400, 'Invalid race position.')
                p = number(sample.get('p'), 0, 1)
                line = number(sample.get('line'), 0, 1)
                speed = number(sample.get('speed'), 0, 90)
                # Sender race clock (ms) lets the other screen replay motion without network jitter.
                stamp = number(sample.get('t', now - room.start), 0, RACE_MS + 5_000)
                last = me.sample
                elapsed = now - room.start
                if last['p'] <= p <= (elapsed + 250) * MAX_PROGRESS_PER_MS and p - last['p'] <= (now - last['at'] + 350) * MAX_PROGRESS_PER_MS:
                    me.sample = dict(p=p, line=line, speed=speed, at=now, t=stamp)
                    if p == 1:
                        room.end('finish', me.seat)
        else:
            raise DuelError(400, 'Unknown lobby action.')
        return room.snapshot(code, me, now)


class GameHandler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def __init__(self, *args, root, archive, **kwargs):
        self.root, self.archive = root, archive
        super().__init__(*args, directory=str(root), **kwargs)

    def setup(self):
        self.request.settimeout(12)
        super().setup()

    def log_request(self, code='-', size='-'):
        # Position polls are intentionally not logged; never log invite codes or tokens.
        path = urlsplit(getattr(self, 'path', '')).path
        if path != '/api/duel':
            self.log_message('%r %r %s %s', getattr(self, 'command', None), path, code, size)

    def list_directory(self, path):
        self.send_error(404, 'Not found')

    def translate_path(self, path):
        if self.archive and urlsplit(path).path == '/coastal-cup-race-ready.zip':
            return str(self.archive)
        return super().translate_path(path)

    def send_head(self):
        target = Path(self.translate_path(self.path)).resolve()
        if (target == self.archive
                or target == self.root and (self.root / 'index.html').resolve() == self.root / 'index.html'
                or target.parent == self.root and target.name in FILES
                or any(self.root / folder in target.parents for folder in ('assets', 'media', 'vendor'))):
            return super().send_head()
        self.send_error(404, 'Not found')
        return None

    def do_POST(self):
        if urlsplit(self.path).path != '/api/duel':
            self.send_error(404, 'Not found')
            return
        try:
            if self.headers.get_content_type() != 'application/json':
                raise DuelError(415, 'Expected JSON.')
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= MAX_BODY:
                raise DuelError(413, 'Invalid request size.')
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise DuelError(400, 'Invalid lobby request.')
            body, status = self.server.duels.act(data), 200
        except DuelError as error:
            body, status = dict(error=str(error)), error.status
        except (ValueError, RecursionError):
            body, status = dict(error='Invalid lobby request.'), 400
        except (TimeoutError, ConnectionError):
            return
        payload = json.dumps(body, separators=(',', ':')).encode()
        try:
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(payload)))
            if status >= 400:
                self.send_header('Connection', 'close')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            self.wfile.write(payload)
        except (TimeoutError, ConnectionError):
            pass


class GameServer(ThreadingHTTPServer):
    request_queue_size = 64


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--bind', default='127.0.0.1')
    parser.add_argument('--archive', type=Path, help='Optional file served as coastal-cup-race-ready.zip')
    args = parser.parse_args()
    handler = partial(GameHandler, root=Path(__file__).resolve().parent,
                      archive=args.archive.resolve() if args.archive else None)
    with GameServer((args.bind, args.port), handler) as server:
        server.duels = Duels()
        print(f'DriftOrDie listening on http://{args.bind}:{server.server_port}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
