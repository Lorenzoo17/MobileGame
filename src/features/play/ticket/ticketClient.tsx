import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  countTickets,
  generateTicketData,
  opening,
  pick,
  replay,
  TICKET_LIMIT_MS,
  TRIES,
  triesOf,
  type Pick,
  type Play as Machine,
  type TicketData,
  type TicketMove,
  type Won,
} from '../../../../shared/ticket.ts'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { NightFair } from '../fair/NightFair.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import card from '../rounds/card.module.css'
import {
  EntryList,
  makePractice,
  makeTimed,
  useRivals,
  useRoundSender,
  Who,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import { FIGURES, hitsText, LETTERS, Ticket } from './Ticket.tsx'
import css from './ticketClient.module.css'

/** Alla fine si resta un attimo a guardare qual era il biglietto vincente. */
const END_PAUSE_MS = 2_800
const NO_MOVE: TicketMove = { picks: [] }
const ENDINGS = { prove: 'Prove finite!', tempo: 'Tempo finito!', finito: 'Biglietti finiti!' }

const coinsText = (n: number) => `${n} ${n === 1 ? 'gettone' : 'gettoni'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: TicketData, move: TicketMove | null) => countTickets(data, move ?? NO_MOVE)?.score ?? 0

/** Il livello appena vinto resta lì finché non arriva quello dopo. */
type Shown = Machine & { until: number }
type Flash = { key: number; text: string; coins: number }

/** Un livello dopo l'altro: si tocca un biglietto, e il numero aiuta a scartare gli altri. */
function Play({ current, error, onMove }: RoundPlayProps<TicketData, TicketMove>) {
  const data = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<TicketMove>(onMove, current.endsAt, error)
  const [machine, setMachine] = useState<Machine>(() => opening(data))
  const [won, setWon] = useState<Shown | null>(null)
  const [flash, setFlash] = useState<Flash | null>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const game = useRef({ machine, picks: [] as Pick[], won, over: false, tick: 0 })

  const finish = (next: Machine) => {
    const g = game.current
    g.over = true
    if (next.over!.why === 'finito') {
      play('game.win')
      return sender.sendAfter({ picks: g.picks }, 900)
    }
    play('ticket.lose')
    play('game.over', { after: 700 })
    sender.sendAfter({ picks: g.picks }, END_PAUSE_MS)
  }

  const frame = () => {
    const g = game.current
    if (g.over) return
    const t = Date.now() - openedAt
    if (g.won && t >= g.won.until) {
      g.won = null
      g.tick = 0
      setWon(null)
      play('ticket.deal')
    }
    const next = advance(g.machine, Math.floor(t))
    if (next !== g.machine) {
      g.machine = next
      setMachine(next)
      return finish(next)
    }
    if (g.won || !bar.current) return
    const m = g.machine
    const left = Math.max(0, Math.min(1, (m.end - Math.max(t, m.start)) / (m.end - m.start)))
    bar.current.style.transform = `scaleX(${left.toFixed(3)})`
    bar.current.style.background = left > 0.5 ? '#5fd87a' : left > 0.22 ? '#ffd43b' : '#ff4b3a'
    // Verso la fine si sente il tempo che scappa.
    const beat = Math.max(0, 6 - Math.ceil((m.end - t) / 1_000))
    if (beat > g.tick) play('game.tick')
    g.tick = beat
  }
  const frameRef = useRef(frame)
  frameRef.current = frame
  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function loop() {
      frameRef.current()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [openedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (ticket: number) => {
    const g = game.current
    if (g.over || g.won) return
    const before = g.machine
    const one: Pick = [Math.round(Date.now() - openedAt), ticket]
    const next = pick(data, before, one)
    if (!next) return
    g.machine = next
    g.picks = [...g.picks, one]
    sender.latest.current = { picks: g.picks }
    setMachine(next)
    const found = next.won.length > before.won.length ? next.won.at(-1)! : null
    if (found) {
      g.won = { ...before, until: next.over ? Infinity : next.start - 250 }
      setWon(g.won)
      setFlash({
        key: one[0],
        text: found.tries === 1 ? 'Al primo colpo!' : found.coins >= 80 ? 'Perfetto!' : 'Trovato!',
        coins: found.coins,
      })
      play('ticket.win', { n: found.level % 8 })
    } else play('ticket.try', { n: next.tried.at(-1)!.hits })
    if (next.over) finish(next)
  }

  const shown = won ?? machine
  const level = data.levels[shown.level]!
  const lost = machine.over && machine.over.why !== 'finito' ? machine.over.why : null
  const solved = !!won || !!lost
  const left = TRIES - triesOf(level, shown.tried) - (won ? 1 : 0)
  const count = level.tickets.length
  const wide = count <= 6
  return (
    <div className={css.play} data-sound="none" onContextMenu={(e) => e.preventDefault()}>
      <NightFair
        fill
        rides={false}
        sign={<span className={css.order}>{lost ? 'Che peccato!' : won ? 'Biglietto vincente!' : 'Trova il vincente'}</span>}
      >
        <div className={css.table}>
          <p className={css.numbers}>
            <span>
              <b>{machine.coins}</b> gettoni
            </span>
            <span>
              Livello <b>{shown.level + 1}</b>
            </span>
          </p>
          <div className={css.booth}>
            <div
              key={shown.level}
              className={wide ? css.tickets : `${css.tickets} ${css.two}`}
              style={{ '--rows': wide ? count : count / 2 } as CSSProperties}
            >
              {level.tickets.map((figures, i) => {
                const hits = shown.tried.find((one) => one.ticket === i)?.hits
                const winner = solved && i === level.secret
                const names = figures.map((kind) => FIGURES[kind]!.name).join(', ')
                return (
                  <button
                    key={i}
                    type="button"
                    data-ticket={i}
                    className={
                      winner
                        ? `${css.pick} ${css.winner}`
                        : hits !== undefined
                          ? `${css.pick} ${css.stamped}`
                          : solved
                            ? `${css.pick} ${css.faded}`
                            : css.pick
                    }
                    style={{ '--i': i } as CSSProperties}
                    aria-label={`Biglietto ${LETTERS[i]}: ${names}${winner ? '. È il vincente' : hits === undefined ? '' : `. ${i === level.clue ? 'Indizio: ' : ''}${hitsText(hits)}`}`}
                    aria-disabled={solved || hits !== undefined}
                    onClick={() => choose(i)}
                  >
                    <Ticket
                      figures={figures}
                      letter={LETTERS[i]!}
                      hits={hits}
                      won={winner}
                      clue={i === level.clue}
                      against={solved && hits !== undefined ? level.tickets[level.secret] : undefined}
                      tall={!wide}
                    />
                  </button>
                )
              })}
            </div>
            {won && flash && (
              <p key={flash.key} className={css.flash}>
                {flash.text} <b>+{flash.coins}</b>
              </p>
            )}
          </div>
          <div className={css.panel}>
            {lost && <p className={css.lost}>{ENDINGS[lost]}</p>}
            <p className={css.tries} role="status" aria-label={`Prove rimaste: ${left}`}>
              Prove
              {Array.from({ length: TRIES }, (_, i) => (
                <span key={i} className={i < left ? css.token : `${css.token} ${css.spent}`} />
              ))}
            </p>
            <p className={css.time}>
              Tempo
              <span>
                <span ref={bar} />
              </span>
            </p>
          </div>
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: TicketData, move: TicketMove | null) {
  const end = advance(replay(data, move ?? NO_MOVE) ?? opening(data), Infinity)
  const sum = (of: (one: Won) => number) => end.won.reduce((total, one) => total + of(one), 0)
  const count = end.won.length
  return {
    end,
    level: data.levels[end.level]!,
    count,
    used: sum((one) => one.ms),
    each: count ? secondsText(sum((one) => one.ms) / count) : '–',
    tries: count ? (sum((one) => one.tries) / count).toLocaleString('it-IT', { maximumFractionDigits: 1 }) : '–',
    why: ENDINGS[end.over!.why],
  }
}
type Stats = ReturnType<typeof statsOf>

/** Le prove dell'ultimo livello, una sotto l'altra, e in fondo il biglietto vincente. */
const Trail = ({ stats: { end, level } }: { stats: Stats }) => (
  <ul className={css.trail}>
    {end.tried.map(({ ticket, hits }) => (
      <li key={ticket}>
        <Ticket
          figures={level.tickets[ticket]!}
          letter={LETTERS[ticket]!}
          hits={hits}
          clue={ticket === level.clue}
          against={level.tickets[level.secret]}
          tall
        />
      </li>
    ))}
    <li>
      <Ticket figures={level.tickets[level.secret]!} letter={LETTERS[level.secret]!} won tall />
    </li>
  </ul>
)

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Livelli</dt>
      <dd>{stats.count}</dd>
    </div>
    <div>
      <dt>Per livello</dt>
      <dd>{stats.each}</dd>
    </div>
    <div>
      <dt>Prove l’uno</dt>
      <dd>{stats.tries}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<TicketData, TicketMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={card.result} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{coinsText(stats.end.coins)}</p>
      <div className={css.summary}>
        <Trail stats={stats} />
        <Numbers stats={stats} />
      </div>
    </div>
  )
}

const ticketRounds: RoundGame<TicketData, TicketMove> = {
  bare: true,
  stepLabel: () => 'Biglietti',
  stepDetail: ({ view, move }) => coinsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(ticketRounds)

const Practice = makePractice<TicketData, TicketData, TicketMove>(ticketRounds, {
  generate: () => generateTicketData(),
  view: (data) => data,
  limitsMs: () => [TICKET_LIMIT_MS],
  outcome: ([done]) => coinsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri biglietti',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 2) }),
})

// ---------------------------------------------------------------- Lo schemino

/** Due biglietti con lo stesso numero, ma per due figure diverse: ognuna è al posto giusto rispetto al vincente. */
const WINNER = [2, 1, 4, 5]
const EXAMPLE = [
  { figures: [1, 5, 4, 2], letter: 'A', hits: 1 },
  { figures: [4, 1, 5, 2], letter: 'B', hits: 1 },
  { figures: WINNER, letter: 'C', won: true },
]
const Guide = () => (
  <figure className={card.guide}>
    <div className={css.guide}>
      {EXAMPLE.map((ticket) => (
        <Ticket key={ticket.letter} {...ticket} against={ticket.won ? undefined : WINNER} />
      ))}
    </div>
    <figcaption className={css.caption}>Stesso numero, figure diverse!</figcaption>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<TicketMove>

function Comparison({ results }: { results: VisibleResults<TicketData, TicketMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="L’ultimo livello">
        <h3>L’ultimo livello</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <p>
                  Livello {mine.end.level + 1}: {mine.why.toLowerCase()}
                </p>
                <Numbers stats={mine} />
                <Trail stats={mine} />
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'gettone' : 'gettoni' })}
        detail={(entry: Entry) => `in ${secondsText(stats.get(entry.player.id)?.used ?? 0)}`}
      />
    </>
  )
}

export const ticketClient: ClientGame<TicketData, TicketMove, TicketData, TicketMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: coinsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di gettoni vince chi ci ha messo meno.',
}
