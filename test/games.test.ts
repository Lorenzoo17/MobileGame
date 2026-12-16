import assert from 'node:assert/strict'
import { test } from 'node:test'
import { READY_GAMES } from '../server/games/registry.ts'
import type { AnyGame } from '../server/games/types.ts'
import { rankDay } from '../server/services/leaderboard.ts'
import type { ChallengeDto, ChallengeResultsDto, ProfileDto, StallGoalsDto } from '../shared/api.ts'
import { accuracyOfLeast, clampAccuracy, GAMES } from '../shared/games.ts'
import { setup } from './setup.ts'
import { testGame } from './testGame.ts'

/*
 * Le regole che ogni minigioco deve rispettare. Girano da sole su tutti i giochi pronti (READY_GAMES):
 * un gioco nuovo, appena registrato, viene controllato senza scrivere niente qui.
 */

const roundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

for (const game of READY_GAMES) {
  const name = game.info.name

  test(`${name}: il modulo è completo e coerente con il catalogo`, () => {
    assert.equal(game.info.id, game.id)
    assert.equal(GAMES[game.id as keyof typeof GAMES], game.info, 'nome e regole sono quelli del catalogo')
    assert.ok(Number.isInteger(game.rulesVersion) && game.rulesVersion >= 1)
    assert.ok(game.info.name && game.info.tagline && game.info.duration && game.info.rules.length > 0)
    assert.ok(game.invalidMoveMessage.length > 0)
  })

  test(`${name}: sfide, mosse, punteggi e precisione rispettano il contratto`, () => {
    for (let i = 0; i < 25; i++) {
      // La sfida si salva in JSON e arriva ai telefoni così: deve sopravvivere al viaggio.
      const data = roundTrip(game.generate())
      assert.deepEqual(roundTrip(data), data)
      const best = game.best?.(data)
      const moves = game.sampleMoves(data)
      assert.ok(moves.length > 0, 'almeno una mossa valida')
      for (const sample of moves) {
        const move = game.moveSchema.parse(roundTrip(sample))
        const outcome = game.evaluate(data, move)
        assert.ok(outcome, `mossa di esempio rifiutata: ${JSON.stringify(sample)}`)
        assert.deepEqual(game.evaluate(data, move), outcome, 'stessa mossa, stesso risultato')
        assert.ok(Number.isFinite(outcome.score) && Number.isFinite(outcome.tiebreak))
        const accuracy = game.accuracy(data, outcome, move)
        assert.ok(accuracy >= 0 && accuracy <= 100, `precisione fuori scala: ${accuracy}`)
        if (best !== undefined) {
          assert.ok(outcome.score <= best, 'nessuna mossa supera il massimo')
          assert.equal(clampAccuracy(accuracy) === 100, outcome.score === best, '100 solo per il massimo')
        }
        // Il punteggio lo calcola il server: una mossa con campi in più si rifiuta.
        if (typeof sample === 'object' && sample !== null && !Array.isArray(sample)) {
          assert.equal(game.moveSchema.safeParse({ ...sample, score: 999 }).success, false, 'campi in più')
        }
      }
      for (const junk of [null, 'mossa', 42, [], {}]) assert.equal(game.moveSchema.safeParse(junk).success, false, JSON.stringify(junk))
    }
  })

  test(`${name}: una giornata intera passando dalle API`, async () => {
    const s = await setup({ games: [game] })
    const { people, group, base, today } = await s.groupOf('vale', 'luca', 'sara')
    const [vale, luca, sara] = people as [(typeof people)[0], (typeof people)[0], (typeof people)[0]]
    const { date } = await today()
    const results = `${base}/challenges/${date}/results`
    const challenge = (await vale.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto
    assert.equal(challenge.game.id, game.id)

    // Dalla mossa migliore alla peggiore, fra quelle di esempio.
    const moves = game
      .sampleMoves(challenge.data)
      .map((move: unknown) => ({ move, outcome: game.evaluate(challenge.data, move)! }))
      .sort((a: { outcome: { score: number } }, b: { outcome: { score: number } }) => b.outcome.score - a.outcome.score)
    const picks = [moves[0], moves[Math.floor(moves.length / 2)], moves.at(-1)]
    assert.equal((await s.submit(vale, group.id, picks[0]!.move)).status, 201)
    assert.equal((await luca.call('GET', results)).body.entries[0].move, null, 'la mossa resta nascosta a chi deve giocare')
    assert.equal((await s.submit(luca, group.id, picks[1]!.move)).status, 201)
    assert.equal((await s.submit(sara, group.id, picks[2]!.move)).status, 201)

    const seen = (await vale.call('GET', results)).body as ChallengeResultsDto
    assert.equal(seen.closed, true)
    assert.equal(seen.bestScore, game.best?.(challenge.data) ?? null)
    const expected = rankDay(
      [vale, luca, sara].map((p, i) => {
        const { move, outcome } = picks[i]!
        const accuracy = clampAccuracy(game.accuracy(challenge.data, outcome, move))
        return { groupId: '', userId: p.me.id, day: date, gameId: game.id, ...outcome, accuracy, move, createdAt: 0 }
      }),
    )
    const byId = new Map(seen.entries.map((e) => [e.player.id, e]))
    for (const { result, position, points } of expected) {
      const entry = byId.get(result.userId)!
      assert.deepEqual(
        [entry.score, entry.tiebreak, entry.accuracy, entry.position, entry.points],
        [result.score, result.tiebreak, result.accuracy, position, points],
      )
    }
  })
}

/** Un gioco in cui meno è meglio e non c'è un massimo da mostrare: la precisione la decide lui. */
const fewestGame: AnyGame = {
  ...testGame,
  id: 'pochi',
  info: { ...testGame.info, id: 'pochi', name: 'Meno è meglio' },
  best: undefined,
  // Il punteggio è 10 − il numero scelto; la precisione: 2 è il minimo possibile, più alto è peggio.
  evaluate: (_data: unknown, { value }: { value: number }) => (value < 2 || value > 10 ? null : { score: 10 - value, tiebreak: 0 }),
  accuracy: (_data: unknown, _outcome: unknown, { value }: { value: number }) => accuracyOfLeast(value, 2),
}

test('ogni giorno il suo gioco: si scelgono gioco e data, e le sfide passate restano del loro', async () => {
  const s = await setup({
    games: [testGame, fewestGame],
    schedule: (day) => (day === '2026-03-11' ? 'pochi' : 'prova'),
    at: '2026-03-10T09:00:00+01:00',
  })
  const { owner: vale, base, play, today } = await s.groupOf('vale')
  assert.equal((await today()).game.id, 'prova')
  await play(vale, 10)
  s.clock.addDays(1)
  assert.deepEqual([(await today()).date, (await today()).game.name], ['2026-03-11', 'Meno è meglio'])
  await play(vale, 4)
  const past = (await vale.call('GET', `${base}/challenges/2026-03-10/results`)).body as ChallengeResultsDto
  assert.deepEqual([past.game.id, past.entries[0]!.accuracy], ['prova', 100], 'ieri resta del gioco di ieri')
})

test('la precisione la decide il gioco, anche senza un massimo, e vale per profilo e traguardi', async () => {
  const s = await setup({ games: [fewestGame] })
  const { owner: vale, others: [luca], base, play, today } = await s.groupOf('vale', 'luca')
  await play(vale, 2)
  await play(luca, 8)
  const seen = (await vale.call('GET', `${base}/challenges/${(await today()).date}/results`)).body as ChallengeResultsDto
  assert.equal(seen.bestScore, null, 'nessun massimo da mostrare')
  assert.deepEqual(seen.entries.map((e) => [e.player.name, e.score, e.accuracy]), [['vale', 8, 100], ['luca', 2, 25]])
  const profile = (await vale.call('GET', '/me/profile')).body as ProfileDto
  assert.deepEqual([profile.perfect, profile.games[0]!.bestAccuracy], [1, 100])
  assert.equal(((await luca.call('GET', '/me/profile')).body as ProfileDto).perfect, 0)
  assert.equal(((await vale.call('GET', `${base}/goals`)).body as StallGoalsDto).stats.perfect, 1)
})
