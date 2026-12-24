import { ChevronLeft, ChevronRight, Fuel, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  bestCoins,
  countCoins,
  dataOf,
  FERRY_LIMIT_MS,
  goodRoutes,
  isOld,
  moveOf,
  NO_TRIPS,
  opening,
  replay,
  type FerryData,
  type FerryMap,
  type FerryMove,
  type OldFerryMove,
} from '../../../../shared/ferry.ts'
import { generateFerryData } from '../../../../shared/ferryGenerator.ts'
import { Button } from '../../../components/Button.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import card from '../rounds/card.module.css'
import { EntryList, makePractice, makeTimed, useRivals, Who, type RoundGame, type RoundRevealProps } from '../rounds/RoundFlow.tsx'
import css from './ferryClient.module.css'
import { FerryBoard } from './FerryBoard.tsx'
import { FerryGame } from './FerryGame.tsx'
import { FerryGuide } from './FerryGuide.tsx'
import type { Voyage } from './FerryScene.tsx'

/** Le sfide di prima avevano una mappa sola e la rotta scritta per intero. */
type AnyData = FerryData | FerryMap
type AnyMove = FerryMove | OldFerryMove

const peopleText = (n: number) => (n === 1 ? '1 passeggero' : `${n.toLocaleString('it-IT')} passeggeri`)
const coinsText = (n: number) => (n === 1 ? '1 gettone' : `${n.toLocaleString('it-IT')} gettoni`)
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`
const scoreOf = (data: FerryData, move: FerryMove | null) => countCoins(data, move ?? NO_TRIPS)?.score ?? 0

// ---------------------------------------------------------------- Com'è andata

const playOf = (data: FerryData, move: FerryMove | null) => replay(data, move ?? NO_TRIPS) ?? opening(data)

/** I cinque viaggi in fila: quanta gente, quanto carburante è avanzato e quanto mancava al massimo. */
function Reveal({ done: { view, move } }: RoundRevealProps<FerryData, FerryMove>) {
  const end = useMemo(() => playOf(view, move), [view, move])
  const best = useMemo(() => view.levels.map((level) => goodRoutes(level)[0]!.coins), [view])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{end.coins === bestCoins(view) ? 'Rotte perfette!' : 'Fine dei viaggi!'}</p>
      <p className={card.big}>{coinsText(end.coins)}</p>
      <ol className={css.trips}>
        {view.levels.map((level, i) => {
          const trip = end.trips[i]
          return (
            <li key={i} className={trip?.coins === best[i] ? css.top : undefined}>
              <b>{i + 1}</b>
              <span>
                {trip?.coins ? (
                  <>
                    <Users size={18} strokeWidth={2.75} role="img" aria-label="Passeggeri" /> {trip.passengers}
                    <Fuel size={18} strokeWidth={2.75} role="img" aria-label="Carburante avanzato" /> {level.fuel - trip.fuelUsed}
                  </>
                ) : (
                  'Non arrivato'
                )}
              </span>
              <span>
                <b>{trip?.coins ?? 0}</b> su {best[i]}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const ferryRounds: RoundGame<FerryData, FerryMove> = {
  bare: true,
  stepLabel: () => 'Viaggi',
  stepDetail: ({ view, move }) => coinsText(scoreOf(view, move)),
  Play: FerryGame,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(ferryRounds)

const Practice = makePractice<FerryData, FerryData, FerryMove>(ferryRounds, {
  generate: () => generateFerryData(),
  view: (data) => data,
  limitsMs: () => [FERRY_LIMIT_MS],
  outcome: ([done]) => coinsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altre mappe',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 2) }),
})

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<AnyMove>

function Comparison({ results }: { results: VisibleResults<AnyData, AnyMove> }) {
  const { entries, data: stored } = results
  const old = isOld(stored)
  const data = useMemo(() => dataOf(stored), [stored])
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf, rival } = rivals
  const moves = useMemo(
    () => new Map(entries.flatMap((e): [string, FerryMove][] => (e.move ? [[e.player.id, moveOf(stored, e.move)]] : []))),
    [entries, stored],
  )
  const movesOf = (entry: Entry) => moves.get(entry.player.id) ?? NO_TRIPS
  const plays = shown.map((entry) => playOf(data, movesOf(entry)))
  const top = data.levels.length - 1
  // Si parte dal viaggio che ha fatto più differenza fra i due.
  const gaps = data.levels.map((_, i) => Math.abs((plays[0]?.trips[i]?.coins ?? 0) - (plays[1]?.trips[i]?.coins ?? 0)))
  const [chosen, setChosen] = useState<number | null>(null)
  const [again, setAgain] = useState(1)
  const n = chosen ?? gaps.indexOf(Math.max(...gaps))
  const level = data.levels[n]!

  const sides = shown.map((entry, i) => ({ entry, trip: plays[i]!.trips[n] }))
  const voyages = sides.flatMap(({ entry, trip }): Voyage[] =>
    trip ? [{ id: `${entry.player.id}-${n}`, route: trip.route, color: colorOf(entry) }] : [],
  )
  return (
    <>
      <section className={css.compare} aria-label="Le rotte a confronto">
        {!old && (
          <div className={css.picker}>
            <button type="button" aria-label="Viaggio precedente" disabled={n === 0} onClick={() => setChosen(n - 1)}>
              <ChevronLeft size={26} strokeWidth={3} />
            </button>
            <h3>
              Viaggio {n + 1} <small>il massimo era {goodRoutes(level)[0]!.coins} gettoni</small>
            </h3>
            <button type="button" aria-label="Viaggio successivo" disabled={n >= top} onClick={() => setChosen(n + 1)}>
              <ChevronRight size={26} strokeWidth={3} />
            </button>
          </div>
        )}
        <FerryBoard key={`${rival?.player.id}-${n}-${again}`} className={css.board} map={level} voyages={voyages} replay />
        {!old && (
          <ul className={css.sides}>
            {sides.map(({ entry, trip }) => (
              <li key={entry.player.id}>
                <Who color={colorOf(entry)} name={nameOf(entry)} />
                <b>{trip?.coins ? `${peopleText(trip.passengers)}, ${coinsText(trip.coins)}` : 'non è arrivato'}</b>
              </li>
            ))}
          </ul>
        )}
        <Button variant="quiet" onClick={() => setAgain((i) => i + 1)}>
          Rivedi il viaggio
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry) => ({
          value: entry.score.toLocaleString('it-IT'),
          unit: old ? (entry.score === 1 ? 'passeggero' : 'passeggeri') : entry.score === 1 ? 'gettone' : 'gettoni',
        })}
        detail={(entry) => {
          if (old) return `${entry.tiebreak} di carburante avanzato`
          const { trips } = playOf(data, movesOf(entry))
          const people = trips.reduce((sum, trip) => sum + (trip.coins ? trip.passengers : 0), 0)
          return `${peopleText(people)} in ${secondsText(trips.reduce((sum, trip) => sum + trip.ms, 0))}`
        }}
      />
    </>
  )
}

export const ferryClient: ClientGame<AnyData, AnyMove, FerryData, FerryMove> = {
  Timed,
  Practice,
  Guide: FerryGuide,
  Comparison,
  describeScore: coinsText,
  bestNote: (best, data) => `Il massimo era ${data && isOld(data) ? peopleText(best) : coinsText(best)}.`,
  moveName: { one: 'rotta', many: 'rotte' },
  tiebreakNote: (data) =>
    isOld(data)
      ? 'A parità di passeggeri sta davanti chi ha avanzato più carburante.'
      : 'A parità di gettoni sta davanti chi ci ha messo meno.',
}
