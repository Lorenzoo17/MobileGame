import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  countPrizes,
  ENOUGH,
  generatePanelData,
  opening,
  PANEL_LIMIT_MS,
  replay,
  standing,
  step,
  type Closed,
  type PanelData,
  type PanelMove,
  type Play as Machine,
  type Step,
} from '../../../../shared/panel.ts'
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
import { Board, Figure, PrizeCard } from './Board.tsx'
import css from './panelClient.module.css'

/** Alla fine si resta un attimo a guardare la strada che vinceva tutto. */
const END_PAUSE_MS = 3_400
const NO_MOVE: PanelMove = { steps: [] }
const ENDINGS = { premi: 'Nessun premio!', tempo: 'Tempo finito!', finito: 'Pannelli finiti!' }

const coinsText = (n: number) => `${n.toLocaleString('it-IT')} ${n === 1 ? 'gettone' : 'gettoni'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: PanelData, move: PanelMove | null) => countPrizes(data, move ?? NO_MOVE)?.score ?? 0

/** Il livello appena chiuso resta lì finché non arriva quello dopo. */
type Shown = { level: number; path: number[]; until: number }
type Flash = { key: number; text: string; coins: number }

/** Un pannello dopo l'altro: si toccano le figure, una volta dalla riga e una dalla colonna. */
function Play({ current, error, onMove }: RoundPlayProps<PanelData, PanelMove>) {
  const data = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<PanelMove>(onMove, current.endsAt, error)
  const [machine, setMachine] = useState<Machine>(() => opening(data))
  const [closed, setClosed] = useState<Shown | null>(null)
  const [flash, setFlash] = useState<Flash | null>(null)
  const [wrong, setWrong] = useState<{ key: number; cell: number } | null>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const game = useRef({ machine, steps: [] as Step[], closed, over: false, tick: 0 })

  const finish = (next: Machine) => {
    const g = game.current
    g.over = true
    if (next.over!.why === 'finito') {
      play('game.win')
      return sender.sendAfter({ steps: g.steps }, 900)
    }
    play('panel.lose')
    play('game.over', { after: 700 })
    sender.sendAfter({ steps: g.steps }, END_PAUSE_MS)
  }

  const frame = () => {
    const g = game.current
    if (g.over) return
    const t = Date.now() - openedAt
    if (g.closed && t >= g.closed.until) {
      g.closed = null
      g.tick = 0
      setClosed(null)
      setFlash(null)
      play('panel.deal')
    }
    const next = advance(g.machine, Math.floor(t))
    if (next !== g.machine) {
      g.machine = next
      setMachine(next)
      return finish(next)
    }
    if (g.closed || !bar.current) return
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

  const choose = (cell: number) => {
    const g = game.current
    if (g.over || g.closed) return
    const before = g.machine
    const one: Step = [Math.max(before.free, Math.round(Date.now() - openedAt)), cell]
    const next = step(data, before, one)
    if (!next) {
      // Fuori dalla riga giusta: non costa niente, ma si sente.
      if (cell !== ENOUGH && !before.path.includes(cell)) {
        setWrong({ key: one[0], cell })
        play('panel.no')
      }
      return
    }
    g.machine = next
    g.steps = [...g.steps, one]
    sender.latest.current = { steps: g.steps }
    setMachine(next)
    const last = next.closed.length > before.closed.length ? next.closed.at(-1)! : null
    const level = data.levels[before.level]!
    const path = cell === ENOUGH ? before.path : [...before.path, cell]
    const count = (list: number[]) => standing(level, list).filter((state) => state.won).length
    const fresh = count(path) - count(before.path)
    if (cell !== ENOUGH) play('panel.pick', { n: before.path.length })
    if (fresh) play('panel.prize', { n: count(path), after: 60 })
    if (last) {
      g.closed = { level: before.level, path, until: next.over ? Infinity : next.start - 250 }
      setClosed(g.closed)
      const all = last.won === level.prizes.length
      setFlash({ key: one[0], text: all ? 'Tutti i premi!' : last.won === 1 ? '1 premio' : `${last.won} premi`, coins: last.coins })
      if (all) play('panel.all', { n: before.level % 8, after: 160 })
    } else if (fresh) setFlash({ key: one[0], text: 'Premio!', coins: next.coins - before.coins })
    if (next.over) finish(next)
  }

  const shown = closed ?? machine
  const level = data.levels[shown.level]!
  const lost = machine.over && machine.over.why !== 'finito' ? machine.over.why : null
  const states = standing(level, shown.path)
  const some = states.some((one) => one.won)
  const live = !closed && !lost
  return (
    <div className={css.play} data-sound="none" onContextMenu={(e) => e.preventDefault()}>
      <NightFair
        fill
        rides={false}
        sign={
          <span className={css.order}>
            {lost
              ? 'Si vinceva così'
              : closed
                ? 'Avanti il prossimo!'
                : shown.path.length % 2
                  ? 'Scegli dalla colonna'
                  : 'Scegli dalla riga'}
          </span>
        }
      >
        <div className={css.table}>
          <p className={css.numbers}>
            <span>
              <b>{machine.coins.toLocaleString('it-IT')}</b> gettoni
            </span>
            <span>
              Livello <b>{shown.level + 1}</b>
            </span>
          </p>
          <ul className={css.prizes} aria-label="I premi">
            {level.prizes.map((prize, i) => (
              <PrizeCard key={`${shown.level}-${i}`} prize={prize} {...states[i]!} />
            ))}
          </ul>
          <div className={css.booth}>
            <div key={shown.level} className={css.screen}>
              <Board
                size={level.size}
                cells={level.cells}
                path={lost ? level.way : shown.path}
                live={live}
                answer={!!lost}
                onPick={choose}
                wrong={wrong}
                label="Il pannello"
              />
            </div>
            {flash && !lost && (
              <p key={flash.key} className={closed ? css.flash : `${css.flash} ${css.brief}`}>
                {flash.text} <b>+{flash.coins}</b>
              </p>
            )}
          </div>
          <div className={css.panel}>
            {lost && <p className={css.lost}>{ENDINGS[lost]}</p>}
            <p className={css.slots} role="status" aria-label={`Mosse rimaste: ${level.moves - shown.path.length}`}>
              {Array.from({ length: level.moves }, (_, i) => {
                const cell = shown.path[i]
                return <span key={i}>{cell !== undefined && <Figure kind={level.cells[cell]!} />}</span>
              })}
            </p>
            <p className={css.time}>
              Tempo
              <span>
                <span ref={bar} />
              </span>
            </p>
            <button type="button" className={css.enough} disabled={!live || !some} onClick={() => choose(ENOUGH)}>
              Avanti
            </button>
          </div>
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: PanelData, move: PanelMove | null) {
  const end = advance(replay(data, move ?? NO_MOVE) ?? opening(data), Infinity)
  const sum = (of: (one: Closed) => number) => end.closed.reduce((total, one) => total + of(one), 0)
  const count = end.closed.length
  const level = data.levels[end.level]!
  // I premi già vinti nell'ultimo livello contano, anche se poi è finito il tempo.
  const last = end.over!.why === 'finito' ? 0 : standing(level, end.path).filter((one) => one.won).length
  return {
    end,
    level,
    count,
    prizes: sum((one) => one.won) + last,
    used: sum((one) => one.ms),
    each: count ? secondsText(sum((one) => one.ms) / count) : '–',
    why: ENDINGS[end.over!.why],
  }
}
type Stats = ReturnType<typeof statsOf>

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Livelli</dt>
      <dd>{stats.count}</dd>
    </div>
    <div>
      <dt>Premi</dt>
      <dd>{stats.prizes}</dd>
    </div>
    <div>
      <dt>A livello</dt>
      <dd>{stats.each}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<PanelData, PanelMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  const { size, cells, way } = stats.level
  return (
    <div className={card.result} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{coinsText(stats.end.coins)}</p>
      <div className={css.summary}>
        <div className={css.mini}>
          <Board
            size={size}
            cells={cells}
            path={way}
            answer
            small={innerHeight < 610}
            label="L’ultimo pannello, con la strada che vinceva tutto"
          />
        </div>
        <Numbers stats={stats} />
      </div>
    </div>
  )
}

const panelRounds: RoundGame<PanelData, PanelMove> = {
  bare: true,
  stepLabel: () => 'Pannelli',
  stepDetail: ({ view, move }) => coinsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(panelRounds)

const Practice = makePractice<PanelData, PanelData, PanelMove>(panelRounds, {
  generate: () => generatePanelData(),
  view: (data) => data,
  limitsMs: () => [PANEL_LIMIT_MS],
  outcome: ([done]) => coinsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri pannelli',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 2) }),
})

// ---------------------------------------------------------------- Lo schemino

/** Un esempio già risolto: la trottola chiude il primo premio e comincia il secondo. */
const LESSON = { size: 3, cells: [0, 5, 3, 2, 4, 0, 3, 1, 5], path: [0, 3, 4, 7] }
const LESSON_PRIZES = [
  { figures: [0, 2, 4], coins: 150 },
  { figures: [4, 1], coins: 100 },
]
const Guide = () => (
  <figure className={card.guide}>
    <div className={css.guide}>
      <div>
        <Board {...LESSON} answer label="Un esempio: papera, pesciolino, trottola, palloncino" />
      </div>
      <ul>
        {LESSON_PRIZES.map((prize) => (
          <PrizeCard key={prize.coins} prize={prize} done={prize.figures.length} won lost={false} />
        ))}
      </ul>
    </div>
    <figcaption className={css.caption}>La trottola vale per tutti e due i premi!</figcaption>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<PanelMove>

function Comparison({ results }: { results: VisibleResults<PanelData, PanelMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="L’ultimo pannello">
        <h3>L’ultimo pannello</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            const { size, cells } = mine.level
            return (
              <figure key={entry.player.id}>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <div className={css.mini}>
                  <Board size={size} cells={cells} path={mine.end.path} small label={`Le ultime mosse di ${nameOf(entry)}`} />
                </div>
                <p>
                  Livello {mine.end.level + 1}: {mine.why.toLowerCase()}
                </p>
                <Numbers stats={mine} />
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: entry.score.toLocaleString('it-IT'), unit: entry.score === 1 ? 'gettone' : 'gettoni' })}
        detail={(entry: Entry) => `in ${secondsText(stats.get(entry.player.id)?.used ?? 0)}`}
      />
    </>
  )
}

export const panelClient: ClientGame<PanelData, PanelMove, PanelData, PanelMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: coinsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di gettoni vince chi ci ha messo meno.',
}
