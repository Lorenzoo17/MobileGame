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
    assert.ok(game.info.rules.length <= 4, 'al massimo quattro regole')
    for (const rule of game.info.rules) {
      assert.ok(rule.replaceAll('**', '').length <= 70, `regola troppo lunga: ${rule}`)
      assert.match(rule, /^[^*]*(\*\*[^*]+\*\*[^*]*)+$/, `ogni regola ha una parola chiave: ${rule}`)
    }
  })

  if (game.rounds) {
    const rounds = game.rounds
    test(`${name}: i turni a tempo si scompongono e si ricompongono senza perdere niente`, () => {
      for (let i = 0; i < 10; i++) {
        const data = roundTrip(game.generate())
        const limits = rounds.limitsMs(data)
        assert.ok(limits.length > 0 && limits.every((ms) => Number.isInteger(ms) && ms >= 1000), 'tempi in millisecondi')
        limits.forEach((_, round) => assert.deepEqual(roundTrip(rounds.view(data, round)), rounds.view(data, round)))
        for (const sample of game.sampleMoves(data)) {
          const parts = rounds.split(sample)
          assert.equal(parts.length, limits.length, 'una mossa per turno')
          assert.deepEqual(rounds.assemble(parts), sample, 'assemble(split(mossa)) = mossa')
          parts.forEach((part, round) => {
            const parsed = rounds.roundSchema.parse(roundTrip(part))
            assert.ok(parsed === null || rounds.acceptRound(data, round, parsed, limits[round]!), `turno ${round} rifiutato`)
          })
        }
        assert.ok(rounds.roundSchema.safeParse(null).success, 'il tempo finito senza mossa si accetta sempre')
      }
    })
  }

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
    // A mezzogiorno: tre partite lunghe di fila, partendo dall’ora vera, la sera passerebbero la mezzanotte.
    const s = await setup({ games: [game], at: '2026-03-10T12:00:00+01:00' })
    const { people, group, base, today } = await s.groupOf('vale', 'luca', 'sara')
    const [vale, luca, sara] = people as [(typeof people)[0], (typeof people)[0], (typeof people)[0]]
    const { date } = await today()
    const results = `${base}/challenges/${date}/results`
    const challenge = (await vale.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto
    assert.equal(challenge.game.id, game.id)
    // Nei giochi a tempo i dati restano nascosti finché non si gioca: qui si prendono dal server.
    const data: unknown = s.ctx.daos.challenges.find(group.id, date)!.data
    assert.deepEqual(challenge.data, game.rounds ? null : data)
    const play = async (p: typeof vale, move: unknown) => {
      if (!game.rounds) return (await s.submit(p, group.id, move)).status
      assert.equal((await s.submit(p, group.id, move)).status, 409, 'nei giochi a tempo niente mossa intera')
      return (await s.playRounds(p, group.id, game.rounds.split(move))).body.finished ? 201 : 0
    }

    // Qui ogni turno si gioca fino allo zero: dove conta il tempo, il server ci scrive il suo (rounds.stamp).
    const stamped = (move: unknown) => {
      const rounds = game.rounds
      if (!rounds?.stamp) return move
      const limits = rounds.limitsMs(data)
      return rounds.assemble(rounds.split(move).map((part, i) => (part === null ? null : rounds.stamp!(data, i, part, limits[i]!))))
    }
    // Dalla mossa migliore alla peggiore, fra quelle di esempio.
    const moves = game
      .sampleMoves(data)
      .map(stamped)
      .map((move: unknown) => ({ move, outcome: game.evaluate(data, move)! }))
      .sort((a: { outcome: { score: number } }, b: { outcome: { score: number } }) => b.outcome.score - a.outcome.score)
    const picks = [moves[0], moves[Math.floor(moves.length / 2)], moves.at(-1)]
    assert.equal(await play(vale, picks[0]!.move), 201)
    assert.equal((await luca.call('GET', results)).body.entries[0].move, null, 'la mossa resta nascosta a chi deve giocare')
    assert.equal(await play(luca, picks[1]!.move), 201)
    assert.equal(await play(sara, picks[2]!.move), 201)

    const seen = (await vale.call('GET', results)).body as ChallengeResultsDto
    assert.equal(seen.closed, !game.rounds, 'nei giochi a turni resta il secondo tentativo')
    assert.equal(seen.bestScore, game.best?.(data) ?? null)
    assert.deepEqual(seen.data, data, 'a sfida chiusa i dati si vedono')
    const expected = rankDay(
      [vale, luca, sara].map((p, i) => {
        const { move, outcome } = picks[i]!
        const accuracy = clampAccuracy(game.accuracy(data, outcome, move))
        return { groupId: '', userId: p.me.id, day: date, gameId: game.id, ...outcome, accuracy, forfeit: false, attempt: 1, move, createdAt: 0 }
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

test('se il gioco del giorno cambia, la sfida si rifà finché nessuno l’ha consegnata', async () => {
  let newest = 'prova'
  const s = await setup({ games: [testGame, fewestGame], schedule: () => newest })
  const first = await s.groupOf('vale', 'luca')
  const second = await s.groupOf('sara', 'gino')
  assert.equal((await first.today()).game.id, 'prova')
  assert.equal((await second.today()).game.id, 'prova')
  await first.play(first.owner, 10)

  newest = 'pochi'
  assert.equal((await first.today()).game.id, 'prova', 'qualcuno ha già consegnato: resta com’era')
  assert.equal((await first.today(first.others[0])).game.id, 'prova', 'uguale per tutti nel gruppo')
  const replaced = await second.today()
  assert.equal(replaced.game.id, 'pochi', 'nessuno ha consegnato: arriva il gioco nuovo')
  const challengeOf = async (p: typeof second.owner) =>
    ((await p.call('GET', `${second.base}/challenges/${replaced.date}`)).body as ChallengeDto).id
  assert.equal(await challengeOf(second.others[0]!), await challengeOf(second.owner), 'e poi resta quella per tutti')
  await second.play(second.owner, 3)
  newest = 'prova'
  assert.equal((await second.today()).game.id, 'pochi', 'dopo una consegna non cambia più')
  const day = (await second.today()).date
  const seen = (await second.owner.call('GET', `${second.base}/challenges/${day}/results`)).body as ChallengeResultsDto
  assert.deepEqual([seen.game.id, seen.entries.find((e) => e.move)?.score], ['pochi', 7])
})

test('se cambiano le regole del gioco del giorno, la sfida si rifà solo dove nessuno ha giocato', async () => {
  const game = { ...testGame }
  const s = await setup({ games: [game] })
  const first = await s.groupOf('vale', 'luca')
  const second = await s.groupOf('sara', 'gino')
  const versionOf = async (g: typeof first) =>
    ((await g.owner.call('GET', `${g.base}/challenges/${(await g.today()).date}`)).body as ChallengeDto).rulesVersion
  await first.play(first.owner, 10)
  assert.deepEqual([await versionOf(first), await versionOf(second)], [1, 1])
  game.rulesVersion = 2
  assert.deepEqual([await versionOf(first), await versionOf(second)], [1, 2])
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
