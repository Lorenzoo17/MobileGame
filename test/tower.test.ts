import assert from 'node:assert/strict'
import { test } from 'node:test'
import { towerGame } from '../server/games/tower.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableDrops,
  buildTower,
  CENTER,
  countTower,
  dropAt,
  generateTowerData,
  LEAD_MS,
  NEXT_MS,
  PEDESTAL_TOP,
  playTower,
  PRIZES,
  swingX,
  TOWER_LIMIT_MS,
  towerAccuracy,
  type TowerData,
} from '../shared/tower.ts'
import { setup } from './setup.ts'

const prize = (top: number, amplitude = 20) => ({ kind: 0, base: 20, top, height: 11, amplitude, periodMs: 2_000, phase: 0 })
// Tutti i premi partono dal centro e vanno a destra: a 1/4 di giro sono al massimo.
const data: TowerData = { prizes: [prize(20), prize(16), prize(14), prize(12)] }

test('la torre si ricostruisce dai tocchi: punto giallo sul ripiano di sotto, oppure il premio cade', () => {
  assert.equal(swingX(data.prizes[0]!, 0), CENTER)
  assert.equal(Math.round(swingX(data.prizes[0]!, 500)), CENTER + 20, 'a un quarto di giro è in fondo')
  const center = LEAD_MS + 1_000 // mezzo giro: di nuovo al centro
  const t1 = buildTower(data, [center])!
  assert.equal(Math.round(t1[0]!.x), CENTER)
  assert.equal(Math.round(t1[0]!.margin), PEDESTAL_TOP / 2)
  // Il secondo arriva dopo la caduta del primo; a un quarto di giro è 20 più in là: il ripiano largo 20 non basta.
  const second = center + NEXT_MS
  const fell = buildTower(data, [center, second + 500])!
  assert.deepEqual(
    fell.map((l) => l.ok),
    [true, false],
  )
  assert.equal(buildTower(data, [center, second + 500, second + 3_000]), null, 'dopo il crollo non si gioca più')
  assert.equal(buildTower(data, [LEAD_MS - 1]), null, 'prima che il premio arrivi')
  assert.equal(buildTower(data, [center, second - 1]), null, 'prima che arrivi il secondo')
  // Al centro anche il secondo: margine pieno (metà del ripiano di sotto).
  const up = buildTower(data, [center, second + 1_000])!
  assert.ok(up.every((l) => l.ok))
  assert.equal(Math.round(up[1]!.margin), 10)
})

test('punti: premi in piedi, a parità il margine dell’appoggio più stretto', () => {
  const sure = playTower(data, [0, 0, 0, 0])
  const risky = playTower(data, [0, 0, 0.8, 0])
  const a = countTower(data, sure)!
  const b = countTower(data, risky)!
  assert.equal(a.score, 4)
  assert.equal(b.score, 4)
  assert.ok(a.tiebreak > b.tiebreak, 'più margine, più sicuro')
  assert.deepEqual(countTower(data, { drops: [] }), { score: 0, tiebreak: 0 })
  assert.equal(countTower(data, playTower(data, [0, 3]))!.score, 1, 'il secondo cade, il primo resta')
  assert.equal(towerAccuracy(PRIZES), 100)
  assert.equal(towerAccuracy(6), 75)
  assert.equal(towerAccuracy(0), 0)
})

test('premi generati: otto, sempre più veloci e con ripiani più stretti, e una torre perfetta sta nel tempo', () => {
  for (let i = 0; i < 200; i++) {
    const d = generateTowerData()
    assert.equal(d.prizes.length, PRIZES)
    assert.equal(new Set(d.prizes.map((p) => p.kind)).size, PRIZES, 'tutti diversi')
    const first = d.prizes[0]!
    const last = d.prizes.at(-1)!
    assert.ok(first.periodMs >= last.periodMs + 900, 'gli ultimi oscillano più veloci')
    assert.ok(first.top > last.top, 'e hanno il ripiano più stretto')
    for (const p of d.prizes) assert.ok(p.top >= 14 && p.top <= 24 && p.amplitude >= 15 && p.amplitude <= 36)
    assert.ok(last.amplitude >= 28, 'gli ultimi oscillano più larghi')
    const speed = (p: typeof first) => p.amplitude / p.periodMs
    assert.ok(speed(last) > 1.4 * speed(first) + 0.004, 'e corrono molto di più')
    const perfect = playTower(d, Array(PRIZES).fill(0))
    assert.equal(countTower(d, perfect)!.score, PRIZES, 'mirando al centro si arriva in cima')
    assert.ok(perfect.drops.at(-1)! < TOWER_LIMIT_MS - 5_000, 'con tempo da avanzare')
  }
  const p = prize(20)
  assert.equal(Math.round(swingX(p, dropAt(p, 0, 60))), 60)
})

test('i tocchi non possono venire dal futuro', () => {
  const move = playTower(data, [0, 0])
  assert.ok(acceptableDrops(data, move.drops, move.drops.at(-1)! + 100))
  assert.ok(!acceptableDrops(data, move.drops, move.drops.at(-1)! - 5_000))
})

test('in gara: i premi si vedono solo quando comincia la torre', async () => {
  const s = await setup({ games: [towerGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<TowerData>
  assert.deepEqual([challenge.game.id, challenge.data], ['torre', null])
  const stored = s.ctx.daos.challenges.find(group.id, date)!.data as TowerData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TowerData>
  assert.deepEqual([first.total, first.current?.view, first.current?.limitMs], [1, stored, TOWER_LIMIT_MS])
  const perfect = playTower(stored, Array(PRIZES).fill(0))
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: perfect.drops })).body.error.code, 'INVALID_MOVE', 'troppo presto')
  s.clock.advance(perfect.drops.at(-1)!)
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: perfect.drops })).status, 200)
  await s.playRounds(luca!, group.id, [playTower(stored, [0, 0, 5]).drops])

  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<TowerData>
  assert.equal(seen.bestScore, PRIZES)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.accuracy]),
    [
      ['vale', 1, 8, 100],
      ['luca', 2, 2, 25],
    ],
  )
})
