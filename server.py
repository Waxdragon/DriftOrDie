#!/usr/bin/env python3
"""Dependency-free static game and private Coastal Team Duel lobbies (1v1 to 3v3)."""
import argparse
import json
import re
import secrets
import threading
import time
import unicodedata
from dataclasses import dataclass, field
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
CODE = re.compile(f'[{ALPHABET}]{{8}}')
LEASE_MS = 20_000
COUNTDOWN_MS = 5_000
DUEL_VERSION = 7
DUEL_HISTORY = 6
TEAM_SIZE = 3
TEAM_NAMES = ('Tide', 'Flare')
CALLS = 4
THROTTLE_FRESH_MS = 700
ROAD_LIMIT = 18.4
GRID_X = (-4.6, 4.6)
MAX_LATERAL_PER_MS = .025
RACE_MS = 100_000  # timeout allowance per lap
DUEL_LAPS = (1, 3, 5)
DEFAULT_DUEL_LAPS = 5
MAX_ROOMS = 80
MAX_BODY = 2048
# Progress is a fraction of the 2,038 m West Bay loop. Allow headroom over stock nitro.
MAX_PROGRESS_PER_MS = .093 / 2038
# Appearance is cosmetic only; keep these in step with the Garage, showroom, and Shop catalogs.
LOOK_CARS = set('blue red green orange purple lambo ferrari288 roma worksFerrari'.split())
LOOK_PAINTS = {'factory', 'marina', 'gold', 'studio'}
LOOK_FLAMES = {'blue', 'amber', 'violet', 'mint'}
LOOK_RIMS = {'stock', 'black', 'gold', 'bronze', 'white', 'red', 'teal'}
LOOK_LIVERY = dict(base={'ocean', 'sunset', 'emerald', 'tangerine', 'violet', 'pearl', 'graphite', 'teal'},
                   stripe={'ivory', 'gold', 'black', 'red', 'aqua', 'white'},
                   style={'twin', 'center', 'split', 'checker', 'fade', 'plain'})
DEFAULT_LOOK = dict(car='red', paint='factory', number=27, flame='blue', rims='stock', livery=None)
PUBLIC_FILES = frozenset(map(Path, '''
    index.html README.md map.osm
    styles/style.css styles/menu.css
    src/game.js src/audio.js
    src/cars/showroom.js src/cars/shop.js src/cars/customs-paint.js src/cars/wheels.js
    src/online/multiplayer.js src/online/duel-sync.js
    src/race/circuit.js src/race/driving.js src/race/rival.js src/race/ghost.js src/race/island.js src/race/island-data.js
    src/rendering/race-look.js src/rendering/precipitation.js
    src/ui/minimap.js src/ui/settings.js
    lamborghini_aventador_sv_police_dubai.glb ferrari_288_gto.glb 2020_ferrari_roma.glb
    lb-works_ferrari_f40_-__free.glb nissan_r35_gt3_from_gran_turismo.glb
'''.split()))


class DuelError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


@dataclass
class Player:
    id: int
    seen: int
    team: int
    name: str
    token: str = field(default_factory=lambda: secrets.token_urlsafe(24))
    ready: bool = False
    look: dict = field(default_factory=lambda: dict(DEFAULT_LOOK))
    throttle: bool = False
    throttle_at: int = 0
    held: int = 0
    rtt: int = 0
    call: dict = field(default_factory=lambda: dict(n=0, k=0))


@dataclass
class TeamRun:
    """The shared car: the captain's browser drives it and reports where it is."""
    sample: dict = field(default_factory=dict)
    history: list = field(default_factory=list)
    finish: int | None = None
    need: int = 1
    size: int = 0

    def grid(self, team, size, start):
        self.sample = dict(p=0, x=GRID_X[team], speed=0, sync=0, boost=0, boostEnd=0, pads=0, at=start, t=0)
        self.history = [self.sample]
        self.finish, self.size, self.need = None, size, size

    def record(self, sample):
        self.sample = sample
        self.history = [*self.history[-(DUEL_HISTORY - 1):], sample]


@dataclass
class Room:
    players: list = field(default_factory=list)
    host_id: int = 0
    captains: list = field(default_factory=lambda: [None, None])
    next_id: int = 1
    phase: str = 'lobby'
    round: int = 0
    start: int = 0
    winner: int | None = None
    reason: str = ''
    elapsed: int = 0
    laps: int = DEFAULT_DUEL_LAPS
    last_result: dict | None = None
    runs: list = field(default_factory=lambda: [TeamRun(), TeamRun()])

    def members(self, team):
        return [p for p in self.players if p.team == team]

    def player(self, token):
        if not isinstance(token, str) or not token.isascii():
            return None
        return next((p for p in self.players if secrets.compare_digest(token, p.token)), None)

    def captain(self, team):
        return next((p for p in self.members(team) if p.id == self.captains[team]), None)

    def settle(self):
        """Keep one captain per team and make everyone confirm any new line-up."""
        for team in (0, 1):
            if self.captain(team) is None:
                first = self.members(team)
                self.captains[team] = first[0].id if first else None
        for p in self.players:
            p.ready = False

    def add(self, now, name, look):
        counts = [len(self.members(0)), len(self.members(1))]
        if min(counts) >= TEAM_SIZE:
            raise DuelError(409, 'This lobby already has six drivers.')
        # Fill the emptier side first; the first player to open Team Flare becomes its captain.
        team = 0 if counts[0] <= counts[1] else 1
        player = Player(self.next_id, now, team, clean_name(name, self.next_id))
        self.next_id += 1
        if look:
            player.look = look
        self.players.append(player)
        if self.phase == 'result':
            self.phase = 'lobby'
        self.settle()
        return player

    def end(self, reason, winner=None, now=None):
        if now is not None:
            for p in self.players:
                self.count_pedal(p, now)
        self.phase, self.reason, self.winner = 'result', reason, winner
        self.last_result = dict(round=self.round, reason=reason, winner=winner, elapsed=self.elapsed)
        for p in self.players:
            p.ready = False
            p.throttle = False

    def count_pedal(self, player, now):
        if player.throttle:
            # Never count the countdown or an indefinitely held pedal from a disconnected client.
            player.held += max(0, min(now, player.throttle_at + THROTTLE_FRESH_MS) - max(self.start, player.throttle_at))

    def remove(self, player, now):
        self.players.remove(player)
        if self.host_id == player.id and self.players:
            self.host_id = self.players[0].id
        if self.phase in ('countdown', 'race'):
            other = 1 - player.team
            # The crew is fixed at GO. Leaving cannot lower the pedal requirement mid-race.
            if self.phase == 'race':
                self.elapsed = max(0, now - self.start)
                self.end('left', other if self.members(other) else None, now)
            elif self.phase == 'countdown':
                self.end('left')
        elif self.phase == 'result':
            self.phase = 'lobby'
        self.settle()

    def tick(self, now):
        for p in [p for p in self.players if now - p.seen > LEASE_MS]:
            self.remove(p, now)
        if self.phase == 'countdown' and now >= self.start:
            self.phase = 'race'
        timeout = self.start + self.laps * RACE_MS
        if self.phase == 'race' and now >= timeout:
            self.elapsed = self.laps * RACE_MS
            self.end('timeout', now=timeout)

    def can_start(self):
        return bool(self.members(0) and self.members(1)) and all(p.ready for p in self.players)

    def snapshot(self, code, me, now):
        racing = self.phase in ('countdown', 'race')
        span = max(self.elapsed, 1)
        teams = []
        for team in (0, 1):
            run, captain = self.runs[team], self.captain(team)
            members = []
            for p in self.members(team):
                row = dict(id=p.id, name=p.name, ready=p.ready, host=p.id == self.host_id,
                           captain=p.id == self.captains[team], rtt=p.rtt,
                           throttle=racing and p.throttle and now - p.throttle_at <= THROTTLE_FRESH_MS,
                           uptime=round(min(1, p.held / span), 3) if self.phase == 'result' else None)
                if me.team == team:
                    row['call'] = p.call
                members.append(row)
            teams.append(dict(name=TEAM_NAMES[team], members=members, look=captain.look if captain else DEFAULT_LOOK,
                              need=run.need, size=run.size, finish=run.finish, samples=run.history, **run.sample))
        return dict(version=DUEL_VERSION, code=code, you=me.id, team=me.team, phase=self.phase, round=self.round,
                    now=now, start=self.start, winner=self.winner, reason=self.reason, ready=me.ready,
                    host=me.id == self.host_id, captain=me.id == self.captains[me.team],
                    startable=self.can_start(), teams=teams, laps=self.laps, last_result=self.last_result)


def clean_look(value):
    """Return a validated appearance, or None so a bad cosmetic never blocks racing."""
    if not isinstance(value, dict):
        return None
    car, paint, number_, flame = (value.get(key) for key in ('car', 'paint', 'number', 'flame'))
    rims = value.get('rims', 'stock')
    livery = value.get('livery')
    if not all(isinstance(option, str) and option in allowed for option, allowed in
               ((car, LOOK_CARS), (paint, LOOK_PAINTS), (flame, LOOK_FLAMES), (rims, LOOK_RIMS))):
        return None
    if type(number_) is not int or not 0 <= number_ <= 99:
        return None
    if paint == 'studio':
        if not isinstance(livery, dict) or any(not isinstance(livery.get(key), str) or livery[key] not in allowed
                                               for key, allowed in LOOK_LIVERY.items()):
            return None
        livery = {key: livery[key] for key in LOOK_LIVERY}
    else:
        livery = None
    return dict(car=car, paint=paint, number=number_, flame=flame, rims=rims, livery=livery)


def number(value, low, high):
    if type(value) not in (float, int) or not low <= value <= high:
        raise DuelError(400, 'Invalid race position.')
    return value


def clean_name(value, fallback):
    if isinstance(value, str):
        safe = ''.join(ch for ch in unicodedata.normalize('NFC', value)
                       if unicodedata.category(ch)[0] in 'LMN' or ch in ' _-.')
        text = ' '.join(safe.split())[:20].strip()
        if any(unicodedata.category(ch)[0] in 'LN' for ch in text):
            return text
    return f'Driver {fallback}'


class Duels:
    def __init__(self):
        self.rooms = {}
        self.lock = threading.Lock()

    def act(self, data, now=None):
        with self.lock:
            # A monotonic clock keeps countdowns and leases independent of clock adjustments.
            now = time.monotonic_ns() // 1_000_000 if now is None else now
            for code, room in list(self.rooms.items()):
                room.tick(now)
                if not room.players:
                    del self.rooms[code]
            return self._act(data, now)

    def _act(self, data, now):
        action, code = data.get('action'), data.get('code', '')
        look = clean_look(data.get('look'))
        if action == 'create':
            if len(self.rooms) >= MAX_ROOMS:
                raise DuelError(503, 'All lobby slots are busy. Try again shortly.')
            while True:
                code = ''.join(secrets.choice(ALPHABET) for _ in range(8))
                if code not in self.rooms:
                    break
            room = self.rooms[code] = Room()
            me = room.add(now, data.get('name'), look)
            room.host_id = me.id
            return dict(token=me.token, **room.snapshot(code, me, now))
        if not isinstance(code, str) or not CODE.fullmatch(code):
            raise DuelError(400, 'Enter a valid 8-character room code.')
        room = self.rooms.get(code)
        if not room:
            raise DuelError(410, 'This lobby closed or expired. Ask your friend for a new invite.')
        if action == 'join':
            if room.phase in ('countdown', 'race'):
                raise DuelError(409, 'A race is underway. Join again when it finishes.')
            me = room.add(now, data.get('name'), look)
            return dict(token=me.token, **room.snapshot(code, me, now))
        # Keep seat credentials private; an invite code is only permission to take an empty seat.
        me = room.player(data.get('token'))
        if me is None:
            raise DuelError(410, 'Your lobby seat expired. Join again with a new invite if needed.')
        me.seen = now
        forming = room.phase in ('lobby', 'result')
        # A ready driver keeps the same car until they cancel Ready or the round ends.
        if look and forming and not me.ready and action in ('poll', 'ready'):
            me.look = look
        if action == 'leave':
            room.remove(me, now)
            return {}
        if action == 'ready':
            if not forming or not room.members(0) or not room.members(1):
                raise DuelError(409, 'Both teams need a driver before anyone can ready up.')
            me.ready = data.get('ready') is True
        elif action == 'name':
            if not forming:
                raise DuelError(409, 'Change your username in the lobby.')
            me.name = clean_name(data.get('name'), me.id)
        elif action == 'laps':
            laps = data.get('laps')
            if me.id != room.host_id or not forming:
                raise DuelError(409, 'Only the host can set the lap count in the lobby.')
            if type(laps) is not int or laps not in DUEL_LAPS:
                raise DuelError(400, 'Choose 1, 3 or 5 laps.')
            if room.laps != laps:
                room.laps = laps
                for player in room.players:
                    player.ready = False
        elif action == 'team':
            team = data.get('team')
            if not forming or team not in (0, 1) or type(team) is not int:
                raise DuelError(409, 'Teams can only change in the lobby.')
            if team != me.team:
                if len(room.members(team)) >= TEAM_SIZE:
                    raise DuelError(409, 'That team is full.')
                me.team = team
                room.settle()
        elif action == 'wheel':
            target = next((p for p in room.members(me.team) if p.id == data.get('target')), None)
            if not forming or room.captains[me.team] != me.id or target is None or target is me:
                raise DuelError(409, 'Only a captain can pass the wheel to a teammate in the lobby.')
            room.captains[me.team] = target.id
            room.settle()
        elif action == 'start':
            if me.id != room.host_id or not forming:
                raise DuelError(409, 'Only the host can start the race.')
            if not room.can_start():
                raise DuelError(409, 'Each team needs at least one player, and everyone must be ready.')
            room.phase, room.start, room.winner, room.reason, room.elapsed = 'countdown', now + COUNTDOWN_MS, None, '', 0
            room.round += 1
            for team in (0, 1):
                room.runs[team].grid(team, len(room.members(team)), room.start)
            for p in room.players:
                p.ready, p.throttle, p.held = False, False, 0
                p.call = dict(n=0, k=0)
        elif action == 'poll':
            self.poll(room, me, data, now)
        else:
            raise DuelError(400, 'Unknown lobby action.')
        return room.snapshot(code, me, now)

    @staticmethod
    def poll(room, me, data, now):
        rtt = data.get('rtt')
        if type(rtt) in (int, float) and 0 <= rtt <= 5000:
            me.rtt = int(rtt)
        if room.phase not in ('countdown', 'race') or data.get('round') != room.round:
            return
        throttle = data.get('throttle')
        if type(throttle) is bool:
            room.count_pedal(me, now)
            me.throttle, me.throttle_at = throttle, now
        call = data.get('call')
        if isinstance(call, dict) and type(call.get('n')) is int and type(call.get('k')) is int \
                and 0 <= call['k'] < CALLS and call['n'] > me.call['n']:
            me.call = dict(n=call['n'], k=call['k'])
        sample = data.get('car')
        if sample is None or room.phase != 'race' or room.captains[me.team] != me.id:
            return
        if not isinstance(sample, dict):
            raise DuelError(400, 'Invalid race position.')
        run = room.runs[me.team]
        raw_progress = number(sample.get('p'), 0, 1)
        # Use the same precision when checking and recording a stopped car's repeated position.
        p = 1 if raw_progress == 1 else min(.999999, round(raw_progress, 6))
        x = number(sample.get('x'), -ROAD_LIMIT, ROAD_LIMIT)
        speed = number(sample.get('speed'), 0, 90)
        sync = number(sample.get('sync', 0), 0, 1)
        # Sender race clock (ms) lets every other screen replay motion without network jitter.
        stamp = min(number(sample.get('t', now - room.start), 0, room.laps * RACE_MS + 5_000), now - room.start + 250)
        boost = number(sample.get('boost', 0), 0, 1)
        boost_end = int(number(sample.get('boostEnd', 0), 0, stamp + 4_500))
        pads = int(number(sample.get('pads', 0), 0, 31))
        last, gap = run.sample, now - run.sample['at']
        rate = MAX_PROGRESS_PER_MS / room.laps
        if (last['t'] < stamp and last['p'] <= p <= (now - room.start + 250) * rate
                and p - last['p'] <= (gap + 350) * rate
                and abs(x - last['x']) <= (gap + 350) * MAX_LATERAL_PER_MS):
            run.record(dict(p=p, x=round(x, 3), speed=round(speed, 2), sync=round(sync, 3),
                            boost=round(boost, 3), boostEnd=boost_end, pads=pads, at=now, t=int(stamp)))
            if p == 1 and run.finish is None:
                run.finish = int(stamp)
                room.elapsed = int(stamp)
                room.end('finish', me.team, min(now, room.start + run.finish))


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
                or target.is_relative_to(self.root) and target.relative_to(self.root) in PUBLIC_FILES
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
            if data.get('action') != 'leave' and data.get('version') != DUEL_VERSION:
                raise DuelError(426, 'Everyone must refresh the game before joining a team duel.')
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
