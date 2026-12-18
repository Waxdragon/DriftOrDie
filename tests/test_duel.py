import unittest

from server import (COUNTDOWN_MS, DUEL_HISTORY, DUEL_VERSION, LEASE_MS, RACE_MS, THROTTLE_FRESH_MS,
                    DuelError, Duels)

BLUE = dict(car='blue', paint='factory', number=1, flame='blue')
GRID = 100
START = GRID + COUNTDOWN_MS


class TeamDuelTests(unittest.TestCase):
    """Teams fill Tide (0) then Flare (1) alternately; each team's first player is its captain."""

    def setUp(self):
        self.duels = Duels()
        self.clock = 0
        self.host = self.duels.act(dict(action='create', name='Hana'), 0)
        self.code = self.host['code']
        self.players = [self.host]

    def join(self, name='Driver', look=None):
        self.clock += 1
        player = self.duels.act(dict(action='join', code=self.code, name=name, look=look), self.clock)
        self.players.append(player)
        return player

    def send(self, player, action, now=None, **fields):
        if now is None:
            self.clock += 1
            now = self.clock
        return self.duels.act(dict(action=action, code=self.code, token=player['token'], **fields), now)

    def fill(self, size):
        while len(self.players) < size * 2:
            self.join(f'P{len(self.players)}')

    def grid(self, at=GRID, laps=1):
        self.send(self.host, 'laps', at - 3, laps=laps)
        for player in self.players:
            self.send(player, 'ready', at - 2, ready=True)
        return self.send(self.host, 'start', at)

    def keep_alive(self, now):
        for player in self.players:
            self.send(player, 'poll', now)

    def test_teams_fill_alternately_with_a_captain_each_and_six_seat_cap(self):
        self.assertEqual((self.host['team'], self.host['captain'], self.host['host']), (0, True, True))
        guest = self.join('Ravi')
        self.assertEqual((guest['team'], guest['captain'], guest['host']), (1, True, False))
        crew = self.join('Mina')
        self.assertEqual((crew['team'], crew['captain']), (0, False))
        self.fill(3)
        with self.assertRaisesRegex(DuelError, 'six drivers'):
            self.join()
        state = self.send(self.host, 'poll')
        self.assertEqual([len(team['members']) for team in state['teams']], [3, 3])
        self.assertEqual([[m['captain'] for m in team['members']] for team in state['teams']],
                         [[True, False, False], [True, False, False]])
        self.assertEqual([team['members'][0]['name'] for team in state['teams']], ['Hana', 'Ravi'])
        with self.assertRaisesRegex(DuelError, 'seat expired'):
            self.duels.act(dict(action='poll', code=self.code, token=self.code), 2)
        for player in self.players:
            self.assertNotIn(player['token'], str(state))

    def test_names_are_clean_and_default(self):
        guest = self.join('  Zoë   山田\u202e <#>17  ')
        self.assertEqual(guest['teams'][1]['members'][0]['name'], 'Zoë 山田 17')
        self.assertEqual(self.join('')['teams'][0]['members'][1]['name'], 'Driver 3')
        self.send(guest, 'name', name='Sol.12')
        self.assertEqual(self.send(self.host, 'poll')['teams'][1]['members'][0]['name'], 'Sol.12')
        self.grid()
        with self.assertRaisesRegex(DuelError, 'in the lobby'):
            self.send(guest, 'name', START + 10, name='Other')

    def test_uneven_teams_can_start_only_when_everyone_is_ready(self):
        with self.assertRaisesRegex(DuelError, 'Each team'):
            self.send(self.host, 'start')
        guest = self.join()
        self.send(self.host, 'ready', ready=True)
        self.send(guest, 'ready', ready=True)
        crew = self.join()
        for player in self.players:
            self.assertFalse(self.send(player, 'poll')['ready'])
        self.send(self.host, 'ready', ready=True)
        self.send(guest, 'ready', ready=True)
        with self.assertRaisesRegex(DuelError, 'everyone must be ready'):
            self.send(self.host, 'start')
        self.send(crew, 'ready', ready=True)
        with self.assertRaisesRegex(DuelError, 'host can start'):
            self.send(guest, 'start')
        self.assertTrue(self.send(self.host, 'poll')['startable'])
        started = self.send(self.host, 'start', 50)
        self.assertEqual((started['phase'], started['start'], started['laps']), ('countdown', 50 + COUNTDOWN_MS, 5))
        self.assertEqual([(team['size'], team['need']) for team in started['teams']], [(2, 2), (1, 1)])
        with self.assertRaisesRegex(DuelError, 'race is underway'):
            self.join()

    def test_three_against_one_requires_every_driver_on_each_team(self):
        self.fill(2)
        self.send(self.players[3], 'team', team=0)
        started = self.grid(laps=5)
        self.assertEqual([(team['size'], team['need']) for team in started['teams']], [(3, 3), (1, 1)])
        for player in self.players[1:]:
            self.send(player, 'poll', START + 10, round=1, throttle=True)
        state = self.send(self.host, 'poll', START + 20)
        self.assertEqual([sum(m['throttle'] for m in team['members']) for team in state['teams']], [2, 1])
        state = self.send(self.host, 'poll', START + 30, round=1, throttle=True)
        self.assertEqual([sum(m['throttle'] for m in team['members']) for team in state['teams']], [3, 1])
        state = self.send(self.players[3], 'poll', START + 40, round=1, throttle=False)
        self.assertEqual([sum(m['throttle'] for m in team['members']) for team in state['teams']], [2, 1])

    def test_host_can_set_laps_before_ready_but_not_midround(self):
        guest = self.join()
        self.send(self.host, 'ready', ready=True)
        with self.assertRaisesRegex(DuelError, 'Only the host'):
            self.send(guest, 'laps', laps=3)
        with self.assertRaisesRegex(DuelError, 'Choose 1, 3 or 5'):
            self.send(self.host, 'laps', laps=10)
        state = self.send(self.host, 'laps', laps=3)
        self.assertEqual(state['laps'], 3)
        self.assertFalse(state['ready'])
        self.grid(laps=3)
        with self.assertRaisesRegex(DuelError, 'in the lobby'):
            self.send(self.host, 'laps', START, laps=1)

    def test_captain_boost_and_pickup_state_reaches_crew_and_opponent(self):
        guest = self.join()
        crew = self.join()
        self.grid()
        self.send(self.host, 'poll', START + 1200, round=1,
                  car=dict(p=.005, x=-4.6, speed=26, t=1200, boost=.7, boostEnd=4900, pads=1))
        for player in (guest, crew):
            sample = self.send(player, 'poll', START + 1220)['teams'][0]['samples'][-1]
            self.assertEqual((sample['boost'], sample['boostEnd'], sample['pads']), (.7, 4900, 1))
        self.send(crew, 'poll', START + 1250, round=1,
                  car=dict(p=.007, x=-4.6, speed=30, t=1250, boost=.8, boostEnd=5000, pads=3))
        self.assertEqual(self.send(guest, 'poll', START + 1290)['teams'][0]['pads'], 1)
        with self.assertRaises(DuelError):
            self.send(self.host, 'poll', START + 1400, round=1,
                      car=dict(p=.007, x=-4.6, speed=30, t=1400, boost=1, boostEnd=9000, pads=2))

    def test_five_lap_samples_are_monotonic_and_first_lap_is_not_the_finish(self):
        self.join()
        self.grid(laps=5)
        self.keep_alive(START)
        for lap in range(1, 6):
            t = lap * 23_000
            self.keep_alive(START + t - 11_500)
            self.keep_alive(START + t)
            state = self.send(self.host, 'poll', START + t, round=1,
                              car=dict(p=lap/5, x=-4.6, speed=50, t=t))
            self.assertEqual(state['teams'][0]['p'], lap/5)
            if lap < 5:
                self.assertEqual(state['phase'], 'race')
                self.assertIsNone(state['winner'])
                self.assertEqual(self.send(self.host, 'poll', START + t + 100, round=1,
                                           car=dict(p=1, x=-4.6, speed=50, t=t+100))['phase'], 'race')
        self.assertEqual((state['phase'], state['winner'], state['teams'][0]['finish']), ('result', 0, 115_000))

    def test_pedal_requirement_matches_the_full_team_size(self):
        for size in (1, 2, 3):
            duels = Duels()
            host = duels.act(dict(action='create'), 0)
            players = [host]
            while len(players) < size * 2:
                players.append(duels.act(dict(action='join', code=host['code']), 1))
            for player in players:
                duels.act(dict(action='ready', code=host['code'], token=player['token'], ready=True), 2)
            state = duels.act(dict(action='start', code=host['code'], token=host['token']), 3)
            self.assertEqual([team['need'] for team in state['teams']], [size, size])

    def test_switch_team_and_pass_the_wheel_in_the_lobby_only(self):
        self.fill(2)
        crew = self.players[2]
        self.assertFalse(crew['captain'])
        state = self.send(self.host, 'wheel', target=crew['you'])
        self.assertEqual([m['captain'] for m in state['teams'][0]['members']], [False, True])
        with self.assertRaisesRegex(DuelError, 'Only a captain'):
            self.send(self.host, 'wheel', target=crew['you'])
        with self.assertRaisesRegex(DuelError, 'Only a captain'):
            self.send(crew, 'wheel', target=self.players[1]['you'])
        self.send(self.players[3], 'team', team=0)
        state = self.send(self.host, 'poll')
        self.assertEqual([len(t['members']) for t in state['teams']], [3, 1])
        with self.assertRaisesRegex(DuelError, 'full'):
            self.send(self.players[1], 'team', team=0)
        with self.assertRaisesRegex(DuelError, 'Teams can only'):
            self.send(self.host, 'team', team='x')
        # Moving a captain away leaves each side with exactly one captain.
        self.send(self.players[2], 'team', team=1)
        for team in self.send(self.host, 'poll')['teams']:
            self.assertEqual(sum(m['captain'] for m in team['members']), 1)

    def test_crew_pedals_are_relayed_fresh_and_counted_in_uptime(self):
        self.fill(3)
        started = self.grid()
        self.assertEqual(started['teams'][0]['need'], 3)
        crew = self.players[2]
        for tick in range(0, 22_000, 100):
            if tick == 10_000:
                self.keep_alive(START + tick)
            self.send(crew, 'poll', START + tick, round=1, throttle=True)
            if tick == 3_000:
                row = next(m for m in self.send(self.host, 'poll', START + tick)['teams'][0]['members'] if m['id'] == crew['you'])
                self.assertTrue(row['throttle'])
                self.assertIsNone(row['uptime'])
        end = 21_900 + THROTTLE_FRESH_MS + 50
        stale = self.send(self.host, 'poll', START + end)
        self.assertFalse(any(m['throttle'] for m in stale['teams'][0]['members']))
        self.send(self.players[1], 'poll', START + end, round=1, car=dict(p=1, x=4.6, speed=50, sync=0, t=end))
        result = self.send(self.host, 'poll', START + end + 100)
        self.assertEqual((result['phase'], result['reason'], result['winner']), ('result', 'finish', 1))
        held = next(m for m in result['teams'][0]['members'] if m['id'] == crew['you'])
        idle = next(m for m in result['teams'][0]['members'] if m['id'] == self.players[4]['you'])
        self.assertGreater(held['uptime'], .95)
        self.assertEqual(idle['uptime'], 0)
        self.assertEqual(result['teams'][1]['finish'], end)

    def test_only_a_captain_moves_the_team_car_inside_physical_limits(self):
        self.fill(2)
        grid = self.grid()
        self.assertEqual([team['x'] for team in grid['teams']], [-4.6, 4.6])
        crew, captain = self.players[2], self.host
        self.send(crew, 'poll', START + 500, round=1, car=dict(p=.01, x=-4.6, speed=20, sync=0, t=500))
        self.assertEqual(self.send(captain, 'poll', START + 600)['teams'][0]['p'], 0)
        self.send(captain, 'poll', START + 1000, round=1, car=dict(p=.003, x=-4.6, speed=20, sync=0, t=1000))
        for bad in (dict(p=.004, x=25, speed=20, t=1100), dict(p=.004, x=0, speed=91, t=1100),
                    dict(p=.004, x=0, speed=20, sync=2, t=1100)):
            with self.assertRaisesRegex(DuelError, 'Invalid race position'):
                self.send(captain, 'poll', START + 1100, round=1, car=bad)
        # Too far too fast is dropped silently, as are stale rounds and early finishes.
        for sample in (dict(p=.5, x=-4.6, speed=20, t=1100), dict(p=.004, x=10, speed=20, t=1200)):
            self.send(captain, 'poll', START + sample['t'], round=1, car=sample)
        self.send(captain, 'poll', START + 1250, round=2, car=dict(p=.004, x=-4, speed=20, t=1250))
        kept = self.send(captain, 'poll', START + 1260)['teams'][0]
        self.assertEqual((kept['p'], kept['x']), (.003, -4.6))
        self.send(captain, 'poll', START + 1300, round=1, car=dict(p=.004, x=-3, speed=20, sync=.4, t=1300))
        seen = self.send(self.players[1], 'poll', START + 1310)['teams'][0]
        self.assertEqual((seen['x'], seen['sync']), (-3, .4))
        for i in range(1, 12):
            self.send(captain, 'poll', START + 1300 + i * 80, round=1,
                      car=dict(p=.004 + i * .0005, x=-3 - i * .1, speed=20, sync=.4, t=1300 + i * 80))
        self.assertEqual(len(self.send(captain, 'poll', START + 2300)['teams'][0]['samples']), DUEL_HISTORY)
        for t, speed in ((2400, 1), (2480, 0)):
            state = self.send(captain, 'poll', START + t, round=1,
                              car=dict(p=.0095678, x=-4.1, speed=speed, t=t))
        self.assertEqual((state['teams'][0]['p'], state['teams'][0]['speed']), (.009568, 0))

    def test_both_teams_see_the_captains_car_and_ready_locks_it(self):
        self.fill(2)
        green = dict(BLUE, car='green')
        self.send(self.host, 'ready', ready=True, look=BLUE)
        self.send(self.host, 'poll', look=green)
        self.assertEqual(self.send(self.players[1], 'poll')['teams'][0]['look']['car'], 'blue')
        self.send(self.host, 'ready', ready=False)
        self.send(self.host, 'poll', look=green)
        self.assertEqual(self.send(self.players[1], 'poll')['teams'][0]['look']['car'], 'green')
        self.send(self.players[2], 'poll', look=dict(BLUE, car='purple'))
        self.assertEqual(self.send(self.players[1], 'poll')['teams'][0]['look']['car'], 'green')
        self.send(self.host, 'wheel', target=self.players[2]['you'])
        self.assertEqual(self.send(self.players[1], 'poll')['teams'][0]['look']['car'], 'purple')
        for bad in (dict(BLUE, car='ufo'), dict(BLUE, paint=[]), dict(BLUE, number=True)):
            self.send(self.players[2], 'poll', look=bad)
        self.assertEqual(self.send(self.players[1], 'poll')['teams'][0]['look']['car'], 'purple')

    def test_calls_are_team_only_and_ordered(self):
        self.fill(2)
        self.grid()
        self.send(self.players[2], 'poll', START + 10, round=1, call=dict(n=5, k=2))
        self.send(self.players[2], 'poll', START + 20, round=1, call=dict(n=4, k=0))
        self.send(self.players[2], 'poll', START + 30, round=1, call=dict(n=9, k=7))
        self.send(self.players[2], 'poll', START + 35, round=0, call=dict(n=9, k=0), throttle=True)
        mine = self.send(self.host, 'poll', START + 40)['teams'][0]['members']
        self.assertEqual(next(m for m in mine if m['id'] == self.players[2]['you'])['call'], dict(n=5, k=2))
        theirs = self.send(self.players[1], 'poll', START + 50)['teams'][0]['members']
        self.assertTrue(all('call' not in member for member in theirs))
        self.assertTrue(all(not member['throttle'] for member in theirs))

    def test_leaving_the_grid_cancels_the_race(self):
        self.fill(3)
        self.grid()
        self.send(self.players[2], 'leave', START - 100)
        state = self.send(self.host, 'poll', START - 90)
        self.assertEqual((state['phase'], state['reason'], state['winner']), ('result', 'left', None))

    def test_captain_leaving_a_live_race_hands_the_win_to_the_other_team(self):
        self.fill(3)
        self.grid()
        self.keep_alive(START + 10)
        self.send(self.players[1], 'leave', START + 30)
        state = self.send(self.host, 'poll', START + 40)
        self.assertEqual((state['phase'], state['reason'], state['winner']), ('result', 'left', 0))
        self.assertEqual(sum(m['captain'] for m in state['teams'][1]['members']), 1)

    def test_crew_leaving_forfeits_instead_of_disabling_their_pedal(self):
        self.fill(3)
        self.grid()
        self.send(self.players[4], 'leave', START + 15)
        state = self.send(self.players[1], 'poll', START + 20)
        self.assertEqual((state['phase'], state['reason'], state['winner']), ('result', 'left', 1))
        self.assertEqual(state['teams'][0]['need'], 3)
        self.assertEqual(len(state['teams'][0]['members']), 2)

    def test_idle_players_expire_and_empty_rooms_close(self):
        guest = self.join()
        self.send(self.host, 'poll', 15_000)
        state = self.send(self.host, 'poll', LEASE_MS + 200)
        self.assertEqual(len(state['teams'][1]['members']), 0)
        with self.assertRaisesRegex(DuelError, 'seat expired'):
            self.send(guest, 'poll', LEASE_MS + 300)
        with self.assertRaisesRegex(DuelError, 'closed or expired'):
            self.duels.act(dict(action='poll', code=self.code, token=self.host['token']), 4 * LEASE_MS)

    def test_race_timeout_and_host_migration(self):
        guest = self.join()
        self.grid()
        for now in range(10_000, RACE_MS + 1, 10_000):
            self.keep_alive(START + now)
        timeout = self.send(self.host, 'poll', START + RACE_MS)
        self.assertEqual((timeout['phase'], timeout['reason'], timeout['winner']), ('result', 'timeout', None))
        self.send(self.host, 'leave', START + RACE_MS + 1)
        state = self.send(guest, 'poll', START + RACE_MS + 2)
        self.assertTrue(state['host'])
        self.assertEqual(state['phase'], 'lobby')
        self.assertEqual(len(state['teams'][0]['members']) + len(state['teams'][1]['members']), 1)
        self.assertEqual(state['last_result'], dict(round=1, reason='timeout', winner=None, elapsed=RACE_MS))

    def test_rematch_resets_race_state(self):
        guest = self.join()
        self.grid()
        self.send(self.host, 'poll', START + 3000, round=1, car=dict(p=.1, x=-4.6, speed=50, sync=0, t=3000))
        self.keep_alive(START + 11_000)
        self.send(guest, 'poll', START + 22_000, round=1, car=dict(p=1, x=4.6, speed=50, sync=0, t=22_000))
        self.send(self.host, 'poll', START + 22_100)
        second = self.grid(START + 22_500)
        self.assertEqual((second['round'], second['winner'], [t['p'] for t in second['teams']]), (2, None, [0, 0]))
        self.assertEqual(second['version'], DUEL_VERSION)
        self.send(self.host, 'poll', second['start'] + 4000, round=1, car=dict(p=.2, x=-4.6, speed=52, sync=0, t=4000))
        self.assertEqual(self.send(guest, 'poll', second['start'] + 4001)['teams'][0]['p'], 0)


if __name__ == '__main__':
    unittest.main()
