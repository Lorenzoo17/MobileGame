import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { GroupSummaryDto } from '../shared/api.ts'
import { createGameRegistry, READY_GAMES } from '../server/games/registry.ts'
import { addDays } from '../server/lib/season.ts'
import { setup } from './setup.ts'
import { testGame } from './testGame.ts'

const GAMES = Array.from({ length: 12 }, (_, i) => ({ ...testGame, info: { ...testGame.info, id: `gioco-${i}`, name: `Gioco ${i}` } })).map(
  (g) => ({
    ...g,
    id: g.info.id,
  }),
)

test('il gioco del giorno è a caso, diverso da gruppo a gruppo, e in un mese non si ripete', () => {
  const registry = createGameRegistry()
  assert.ok(registry.restFor >= 31, 'riposa almeno un mese')
  const run = (group: string) => {
    const out: string[] = []
    for (let i = 0; i < 400; i++) out.push(registry.pick(group, addDays('2026-01-01', i), out.toReversed().slice(0, registry.restFor)).id)
    return out
  }
  const [a, b] = [run('gruppo-a'), run('gruppo-b')]
  assert.deepEqual(a, run('gruppo-a'), 'a parità di storico esce sempre lo stesso')
  for (const list of [a, b]) {
    for (let i = 0; i + 31 <= list.length; i++)
      assert.equal(new Set(list.slice(i, i + 31)).size, 31, `dal giorno ${i} un gioco torna troppo presto`)
    assert.equal(new Set(list).size, READY_GAMES.length, 'prima o poi escono tutti')
  }
  assert.ok(a.filter((id, i) => id === b[i]).length < 40, 'due gruppi hanno quasi sempre giochi diversi')
})

test('con un solo gioco esce sempre quello', () => {
  const registry = createGameRegistry([testGame])
  assert.equal(registry.pick('g', '2026-01-02', ['prova']).id, 'prova')
})

test('nell’app: Home e gruppo dicono lo stesso gioco, uguale per tutti e senza ripetizioni', async () => {
  const s = await setup({ games: GAMES, schedule: null, at: '2026-03-01T09:00:00+01:00' })
  const groups = [await s.groupOf('vale', 'luca'), await s.groupOf('sara', 'gino')]
  const seen: string[][] = [[], []]
  for (let day = 0; day < 9; day++) {
    for (const [i, g] of groups.entries()) {
      // La Home si guarda prima che la sfida esista: deve annunciare proprio quella che nascerà.
      const [home] = (await g.owner.call('GET', '/groups')).body as GroupSummaryDto[]
      const game = (await g.today()).game
      assert.equal(home!.gameName, game.name)
      assert.equal((await g.today(g.others[0])).game.id, game.id, 'uguale per tutti nel gruppo')
      seen[i]!.push(game.id)
    }
    s.clock.addDays(1)
  }
  for (const list of seen) assert.equal(new Set(list).size, 9)
  assert.notDeepEqual(seen[0], seen[1])
})
