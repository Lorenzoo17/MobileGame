import assert from 'node:assert/strict'
import { test } from 'node:test'
import { towerGame } from '../server/games/tower.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import { ENDLESS_LEVELS } from '../shared/endless.ts'
import {
  acceptableDrops,
  buildTower,
  CENTER,
  countTower,
  dropAt,
  generateTowerData,
  LAND_MS,
  LEAD_MS,
  LEVEL_PRIZES,
  NEXT_MS,
  PEDESTAL_TOP,
  playLevel,
  playTower,
  slideAt,
  slideStart,
  swingX,
  TOWER_LIMITS_MS,
  towerAccuracy,
  type Prize,
  type TowerData,
  type TowerLevel,
} from '../shared/tower.ts'
import { setup } from './setup.ts'

const prize = (top: number, amplitude = 20) => ({ kind: 0, top, height: 11, amplitude, periodMs: 2_000, phase: 0 })
// Tutti i premi partono dal centro e vanno a destra: a 1/4 di giro sono al massimo.
const still: TowerLevel = { prizes: [prize(20), prize(16), prize(14), prize(12)], slide: null }
// Lo stesso, ma il piedistallo scorre di 10 avanti e indietro in 4 secondi.
const moving: TowerLevel = { ...still, slide: { amplitude: 10, periodMs: 4_000, phase: 0, speedUp: 0, fromPrize: 0 } }

test('la torre si ricostruisce dai tocchi: punto giallo sul ripiano di sotto, oppure il premio cade', () => {
  assert.equal(swingX(still.prizes[0]!, 0), CENTER)
  assert.equal(Math.round(swingX(still.prizes[0]!, 500)), CENTER + 20, 'a un quarto di giro è in fondo')
  const center = LEAD_MS + 1_000 // mezzo giro: di nuovo al centro
  const t1 = buildTower(still, [center])!
  assert.equal(Math.round(t1[0]!.x), 0, 'al centro del piedistallo')
  assert.equal(Math.round(t1[0]!.margin), PEDESTAL_TOP / 2)
  // Il secondo arriva dopo la caduta del primo; a un quarto di giro è 20 più in là: il ripiano largo 20 non basta.
  const second = center + NEXT_MS
  const fell = buildTower(still, [center, second + 500])!
  assert.deepEqual(
    fell.map((l) => l.ok),
    [true, false],
  )
  assert.equal(buildTower(still, [center, second + 500, second + 3_000]), null, 'dopo il crollo non si gioca più')
  assert.equal(buildTower(still, [LEAD_MS - 1]), null, 'prima che il premio arrivi')
  assert.equal(buildTower(still, [center, second - 1]), null, 'prima che arrivi il secondo')
  // Al centro anche il secondo: margine pieno (metà del ripiano di sotto).
  const up = buildTower(still, [center, second + 1_000])!
  assert.ok(up.every((l) => l.ok))
  assert.equal(Math.round(up[1]!.margin), 10)
})

test('nell’ultima torre conta dove si trova il piedistallo quando il premio arriva giù', () => {
  const center = LEAD_MS + 1_000
  // Il premio cade al centro della pagina, ma intanto il piedistallo è andato avanti: atterra spostato al contrario.
  const shift = slideAt(moving, center + LAND_MS)
  assert.ok(Math.abs(shift) > 5)
  const [landing] = buildTower(moving, [center])!
  assert.equal(Math.round(landing!.x * 10), Math.round(-shift * 10))
  // Mirando con il piedistallo in movimento si arriva in cima lo stesso, ognuno sopra quello di sotto.
  const drops = playLevel(moving, [0, 0, 0, 0])
  const tower = buildTower(moving, drops)!
  assert.ok(tower.every((l) => l.ok && Math.abs(l.x) < 0.6))
  assert.equal(Math.round(swingX(still.prizes[0]!, dropAt(still, 0, 0, 10))), CENTER + 10)
})

test('nella seconda torre il piedistallo parte, dal centro, quando arriva il quarto premio', () => {
  const second: TowerLevel = {
    prizes: [prize(20), prize(20), prize(20), prize(20), prize(20)],
    slide: { amplitude: 10, periodMs: 4_000, phase: 0, speedUp: 0, fromPrize: 3 },
  }
  const drops = playLevel(second, [0, 0, 0])
  assert.equal(slideStart(second, drops.slice(0, 2)), Infinity, 'con due premi giù è ancora fermo')
  const start = slideStart(second, drops)
  assert.equal(start, drops[2]! + NEXT_MS, 'parte quando arriva il quarto')
  assert.equal(slideAt(second, start - 1, start), 0)
  assert.equal(slideAt(second, start, start), 0, 'parte dal centro, senza salti')
  assert.equal(Math.round(slideAt(second, start + 1_000, start)), 10, 'dopo un quarto di giro è in fondo')
  // I primi tre non sentono niente: si costruiscono come con il piedistallo fermo.
  const still3 = buildTower({ ...second, slide: null }, drops)!
  assert.deepEqual(buildTower(second, drops), still3)
  // Dal quarto conta dove sta il piedistallo, e mirando bene si arriva in cima lo stesso.
  const full = playLevel(second, [0, 0, 0, 0, 0])
  const tower = buildTower(second, full)!
  assert.ok(tower.every((l) => l.ok && Math.abs(l.x) < 0.6))
  const fixed = buildTower({ ...second, slide: null }, full)!
  assert.ok(Math.abs(fixed[3]!.x - tower[3]!.x) > 1, 'con il piedistallo fermo il quarto cadrebbe altrove')
})

test('nell’ultima torre il piedistallo scorre sempre più in fretta', () => {
  const crossings = (level: TowerLevel, from: number, to: number) => {
    let n = 0
    for (let t = from; t < to; t += 5) if (Math.sign(slideAt(level, t)) !== Math.sign(slideAt(level, t + 5))) n++
    return n
  }
  const speeding: TowerLevel = { ...still, slide: { amplitude: 10, periodMs: 4_000, phase: 0.1, speedUp: 0.9, fromPrize: 0 } }
  assert.equal(crossings(moving, 0, 10_000), crossings(moving, 10_000, 20_000), 'senza speedUp va sempre uguale')
  assert.ok(
    crossings(speeding, 10_000, 20_000) > 1.5 * crossings(speeding, 0, 10_000),
    'nei secondi 10–20 va molto più veloce che nei primi 10',
  )
  // Mirando bene si arriva in cima lo stesso.
  const tower = buildTower(speeding, playLevel(speeding, [0, 0, 0, 0]))!
  assert.ok(tower.every((l) => l.ok))
})

test('punti: i premi in piedi fino alla prima caduta, a parità il margine dell’appoggio più stretto', () => {
  const data: TowerData = { levels: [still, still, moving] }
  const sure = playTower(data, [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0],
  ])
  const risky = playTower(data, [
    [0, 0, 0.8, 0],
    [0, 0, 0, 0],
    [0, 0, 0],
  ])
  const a = countTower(data, sure)!
  const b = countTower(data, risky)!
  assert.equal(a.score, 11)
  assert.equal(b.score, 11)
  assert.ok(a.tiebreak > b.tiebreak, 'più margine, più sicuro')
  assert.equal(
    countTower(
      data,
      playTower(data, [
        [0, 3],
        [0, 0, 0, 0],
      ]),
    )!.score,
    1,
    'il secondo cade: la partita finisce lì',
  )
  assert.deepEqual(
    playTower(data, [
      [0, 3],
      [0, 0, 0, 0],
    ]).drops.slice(1),
    [[], []],
    'e le torri dopo non si giocano',
  )
  const after = { drops: [playLevel(still, [0, 3]), playLevel(still, [0, 0, 0, 0]), []] }
  assert.equal(countTower(data, after)!.score, 1, 'dopo la caduta non conta più niente')
  const over = towerGame.rounds!.over!
  assert.deepEqual(
    [over(data, 0, sure.drops[0]!), over(data, 0, playLevel(still, [0, 0])), over(data, 0, null)],
    [false, true, true],
    'si va avanti solo con la torre completa',
  )
  assert.equal(countTower(data, { drops: [[], [], [], []] }), null, 'non ci sono quattro torri')
  assert.equal(countTower(data, { drops: [[LEAD_MS - 1]] }), null)
  assert.deepEqual([0, 5, 11, 18, 34, 49, 50, 90].map(towerAccuracy), [0, 20, 38, 60, 85, 99, 100, 100])
})

test('premi generati: torri da 5, 6, 7 e poi 8 premi, sempre più difficili, e una partita perfetta sta nel tempo', () => {
  assert.equal(LEVEL_PRIZES.length, ENDLESS_LEVELS)
  assert.deepEqual(LEVEL_PRIZES.slice(0, 5), [5, 6, 7, 8, 8])
  for (let i = 0; i < 20; i++) {
    const d = generateTowerData()
    assert.deepEqual(
      d.levels.map((l) => l.prizes.length),
      LEVEL_PRIZES,
    )
    assert.deepEqual(
      d.levels.map((l) => l.slide?.fromPrize ?? null),
      [null, 3, ...LEVEL_PRIZES.slice(2).map(() => 0)],
      'ferma nella prima, dal quarto premio nella seconda, da subito dalla terza',
    )
    for (const level of d.levels) assert.equal(new Set(level.prizes.map((p) => p.kind)).size, level.prizes.length, 'tutti diversi')
    const first = d.levels[0]!.prizes[0]!
    const last = d.levels[2]!.prizes.at(-1)!
    assert.ok(first.top > last.top + 4, 'gli ultimi hanno il ripiano più stretto')
    assert.ok(last.amplitude > first.amplitude + 6, 'oscillano più larghi')
    const speed = (p: typeof first) => p.amplitude / p.periodMs
    assert.ok(speed(last) > 3 * speed(first), 'e corrono molto di più')
    // Le prime otto torri si possono fare tutte, con tempo da avanzare.
    const eight = LEVEL_PRIZES.slice(0, 8)
    const perfect = playTower(
      d,
      eight.map((n) => Array(n).fill(0)),
    )
    assert.equal(
      countTower(d, perfect)!.score,
      eight.reduce((a, b) => a + b),
      'mirando al centro si arriva in cima',
    )
    perfect.drops
      .slice(0, 8)
      .forEach((drops, level) => assert.ok(drops.at(-1)! < TOWER_LIMITS_MS[level]! - 3_000, `torre ${level + 1} con tempo da avanzare`))
  }
})

test('ogni torre è più veloce di quella prima (a metà delle estrazioni)', () => {
  const speed = (p: Prize) => p.amplitude / p.periodMs
  const mean = (l: TowerLevel) => l.prizes.reduce((sum, p) => sum + speed(p), 0) / l.prizes.length
  const levels = generateTowerData(() => 0.5).levels
  const [one, two, three] = levels as [TowerLevel, TowerLevel, TowerLevel]
  assert.ok(mean(two) > 1.6 * mean(one), 'la seconda è molto più veloce della prima')
  assert.ok(mean(three) > mean(two), 'la terza più ancora')
  assert.ok(speed(three.prizes.at(-1)!) > 1.3 * speed(two.prizes.at(-1)!), 'e alla fine corre molto di più')
  for (let i = 3; i < 10; i++) assert.ok(mean(levels[i]!) > mean(levels[i - 1]!), `la torre ${i + 1} più della ${i}`)
  for (let i = 3; i < 10; i++) {
    const [now, before] = [levels[i]!.slide!, levels[i - 1]!.slide!]
    assert.ok(now.periodMs <= before.periodMs && now.speedUp >= before.speedUp, `la pedana della torre ${i + 1} corre di più`)
  }
})

test('i tocchi non possono venire dal futuro', () => {
  const drops = playLevel(still, [0, 0])
  assert.ok(acceptableDrops(still, drops, drops.at(-1)! + 100))
  assert.ok(!acceptableDrops(still, drops, drops.at(-1)! - 5_000))
})

test('in gara: ogni torre si vede solo quando comincia', async () => {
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
  // Vale completa tre torri e nella quarta le cade il secondo premio; Luca cade nella prima.
  const vales = playTower(stored, [...LEVEL_PRIZES.slice(0, 3).map((n) => Array(n).fill(0)), [0, 3]]).drops.slice(0, 4)
  for (const [level, drops] of vales.entries()) {
    const next = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TowerLevel>
    assert.deepEqual(
      [next.total, next.current?.view, next.current?.limitMs],
      [ENDLESS_LEVELS, stored.levels[level], TOWER_LIMITS_MS[level]],
    )
    if (level === 0) {
      assert.equal((await vale!.call('POST', `${attempt}/move`, { move: drops })).body.error.code, 'INVALID_MOVE', 'troppo presto')
    }
    s.clock.advance(drops.at(-1)!)
    const done = (await vale!.call('POST', `${attempt}/move`, { move: drops })).body as AttemptDto<TowerLevel>
    assert.equal(done.finished, level === 3, 'la partita finisce con la prima torre non completa')
  }
  await s.playRounds(
    luca!,
    group.id,
    playTower(stored, [
      [0, 0, 5],
      [0, 0, 0, 0, 0, 0],
    ]).drops.slice(0, 2),
  )

  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<TowerData>
  assert.equal(seen.bestScore, null)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.accuracy]),
    [
      ['vale', 1, 19, 61],
      ['luca', 2, 2, 8],
    ],
  )
})
