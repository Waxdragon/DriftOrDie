import unittest

from server import COUNTDOWN_MS, LEASE_MS, RACE_MS, DuelError, Duels


class DuelTests(unittest.TestCase):
    def setUp(self):
        self.duels = Duels()
        self.host = self.duels.act({'action': 'create'}, 0)
        self.code = self.host['code']
        self.guest = self.duels.act({'action': 'join', 'code': self.code}, 1)

    def send(self, seat, action, now, **fields):
        return self.duels.act(dict(action=action, code=self.code, token=seat['token'], **fields), now)

    def grid(self, at=5):
        self.send(self.host, 'ready', at-2, ready=True)
        self.send(self.guest, 'ready', at-1, ready=True)
        return self.send(self.host, 'start', at)

    def hold_connections(self, until):
        for now in range(10_000, until, 10_000):
            for seat in (self.host, self.guest):
                self.send(seat, 'poll', now)

    def test_private_two_seat_lobby(self):
        with self.assertRaisesRegex(DuelError, 'two drivers'):
            self.duels.act({'action': 'join', 'code': self.code}, 2)
        with self.assertRaisesRegex(DuelError, 'seat expired'):
            self.duels.act({'action': 'poll', 'code': self.code, 'token': self.code}, 2)
        self.assertNotIn('token', self.send(self.host, 'poll', 2)['peer'])
        with self.assertRaisesRegex(DuelError, 'both drivers are ready'):
            self.send(self.host, 'start', 3)
        self.send(self.host, 'ready', 3, ready=True)
        self.send(self.guest, 'ready', 3, ready=True)
        with self.assertRaisesRegex(DuelError, 'host can start'):
            self.send(self.guest, 'start', 4)

    def test_grid_position_finish_and_rematch(self):
        host = self.grid()
        start = 5 + COUNTDOWN_MS
        self.assertEqual((host['phase'], host['start'], host['peer']['line']), ('countdown', start, 0))
        early_car = dict(p=1, line=1, speed=0)
        guest = self.send(self.guest, 'poll', start-1, round=1, car=early_car)
        self.assertEqual((guest['start'], guest['peer']['p']), (start, 0))
        self.send(self.host, 'poll', start, round=1, car=early_car)
        self.assertEqual(self.send(self.guest, 'poll', start+1)['peer']['p'], 0)
        self.send(self.host, 'poll', start+5000, round=1, car=dict(p=.2, line=.6, speed=52))
        guest = self.send(self.guest, 'poll', start+5100)
        self.assertEqual((guest['phase'], guest['peer']['line'], guest['peer']['p']), ('race', .6, .2))
        self.send(self.guest, 'poll', start+15_000)
        host = self.send(self.host, 'poll', start+19_000, round=1, car=early_car)
        self.assertEqual((host['phase'], host['winner']), ('result', 0))
        self.assertEqual(self.send(self.guest, 'poll', start+19_040)['winner'], 0)
        second = self.grid(start+19_050)
        self.assertEqual((second['round'], second['peer']['p'], second['winner']), (2, 0, None))
        self.send(self.host, 'poll', second['start']+4000, round=1, car=dict(p=.2, line=1, speed=52))
        self.assertEqual(self.send(self.guest, 'poll', second['start']+4001)['peer']['p'], 0)

    def test_relays_validated_car_look_and_sender_clock(self):
        look = dict(car='lambo', paint='factory', number=7, flame='mint', rims='stock', livery=None)
        self.assertEqual(self.send(self.host, 'poll', 2)['peer']['look']['car'], 'red')
        self.send(self.guest, 'poll', 3, look=look)
        self.assertEqual(self.send(self.host, 'poll', 4)['peer']['look'], look)
        for bad in (dict(look, car='nissan'), dict(look, paint='neon'), dict(look, number=100), dict(look, flame='x'),
                    dict(look, number=True), 'lambo'):
            self.send(self.guest, 'poll', 5, look=bad)
            self.assertEqual(self.send(self.host, 'poll', 6)['peer']['look'], look)
        studio = dict(car='blue', paint='studio', number=88, flame='blue', rims='gold',
                      livery=dict(base='pearl', stripe='aqua', style='checker'))
        self.send(self.guest, 'poll', 5, look=dict(studio, extra='ignored'))
        self.assertEqual(self.send(self.host, 'poll', 5)['peer']['look'], studio)
        for bad in (dict(studio, livery=None), dict(studio, livery=dict(studio['livery'], style='glitter')), dict(studio, rims='neon')):
            self.send(self.guest, 'poll', 5, look=bad)
            self.assertEqual(self.send(self.host, 'poll', 5)['peer']['look'], studio)
        self.send(self.guest, 'poll', 5, look=look)
        grid = self.grid(10)
        self.assertEqual(grid['peer']['look'], look)
        start = grid['start']
        self.send(self.guest, 'poll', start + 1000, round=1, car=dict(p=.01, line=.5, speed=20, t=980))
        self.assertEqual(self.send(self.host, 'poll', start + 1001)['peer']['t'], 980)
        with self.assertRaisesRegex(DuelError, 'Invalid race position'):
            self.send(self.guest, 'poll', start + 1100, round=1, car=dict(p=.02, line=.5, speed=20, t=-1))
        self.send(self.guest, 'poll', start + 1200, round=1, car=dict(p=.02, line=.5, speed=20))
        self.assertEqual(self.send(self.host, 'poll', start + 1201)['peer']['t'], 1200)

    def test_departure_and_timeout(self):
        self.grid()
        self.send(self.guest, 'leave', 6)
        host = self.send(self.host, 'poll', 7)
        self.assertEqual((host['phase'], host['reason'], host['peer']), ('result', 'left', None))
        self.guest = self.duels.act({'action': 'join', 'code': self.code}, 8)
        grid = self.grid(12)
        self.hold_connections(grid['start']+RACE_MS)
        host = self.send(self.host, 'poll', grid['start']+RACE_MS)
        self.assertEqual((host['phase'], host['winner'], host['reason']), ('result', None, 'timeout'))

    def test_expiration(self):
        with self.assertRaisesRegex(DuelError, 'closed or expired'):
            self.send(self.guest, 'poll', LEASE_MS+2)


if __name__ == '__main__':
    unittest.main()
