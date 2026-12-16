import { Pointer, RotateCw } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  bestSuitcase,
  cellsOf,
  COLS,
  generateSuitcaseData,
  packed,
  rotated,
  ROWS,
  sizeOf,
  SUITCASE_LIMIT_MS,
  type Placement,
  type SuitcaseData,
  type SuitcaseMove,
} from '../../../../shared/suitcase.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { RoundClock } from '../RoundClock.tsx'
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
import board from './SuitcaseBoard.module.css'
import { GX, GY, PieceShape, Placed, SuitcaseBody, SuitcaseView } from './SuitcaseBoard.tsx'
import css from './suitcaseClient.module.css'

/** Il disegno è in caselle: la valigia in alto, il banco con i cinque posti sotto. */
const VIEW_W = 7
const VIEW_H = 10.5
const BENCH_SCALE = 0.5
const SLOT = 2.1
const SLOTS: [number, number][] = [
  [0.2, 6.15],
  [2.45, 6.15],
  [4.7, 6.15],
  [1.32, 8.25],
  [3.57, 8.25],
]
/** Il pezzo preso sta un po' sopra il dito, così si vede dove va. */
const LIFT = 1.4
const CLOSE_MS = 700
const END_PAUSE_MS = 1_200

type Held = { piece: number; rot: number; fx: number; fy: number; sx: number; sy: number; moved: boolean; from: 'bench' | 'case' }

const freeText = (n: number) => `${n} ${n === 1 ? 'casella libera' : 'caselle libere'}`
const valueOf = (data: SuitcaseData, placements: Placement[]) => packed(data, placements) ?? { value: 0, free: COLS * ROWS }

/** Dove andrebbe il pezzo lasciato lì: l'angolo in alto a sinistra, in caselle della valigia. */
function snapOf(data: SuitcaseData, held: Held) {
  const { w, h } = sizeOf(rotated(data.pieces[held.piece]!.cells, held.rot))
  return { piece: held.piece, rot: held.rot, x: Math.round(held.fx - w / 2 - GX), y: Math.round(held.fy - LIFT - h / 2 - GY) }
}

function Play({ current, pending, error, onMove }: RoundPlayProps<SuitcaseData, Placement[]>) {
  const data = current.view
  const [placements, setPlacements] = useState<Placement[]>([])
  const [benchRot, setBenchRot] = useState(() => data.pieces.map(() => 0))
  const [held, setHeld] = useState<Held | null>(null)
  const [closing, setClosing] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const sender = useRoundSender<Placement[]>(onMove, current.endsAt, error)
  const locked = closing || pending || sender.sent.current

  const update = (next: Placement[]) => {
    setPlacements(next)
    sender.latest.current = next
  }
  // Dal dito alle caselle del disegno, anche quando il disegno è più stretto del suo riquadro.
  const pointOf = (event: PointerEvent) => {
    const matrix = svg.current!.getScreenCTM()!.inverse()
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
    return { x: at.x, y: at.y }
  }

  const grab = (event: PointerEvent, piece: number) => {
    if (locked || held) return
    event.stopPropagation()
    try {
      svg.current!.setPointerCapture(event.pointerId)
    } catch {
      // Senza cattura il trascinamento funziona lo stesso dentro il disegno.
    }
    const at = pointOf(event)
    const inCase = placements.find((p) => p.piece === piece)
    setHeld({
      piece,
      rot: inCase?.rot ?? benchRot[piece]!,
      fx: at.x,
      fy: at.y,
      sx: at.x,
      sy: at.y,
      moved: false,
      from: inCase ? 'case' : 'bench',
    })
  }
  const move = (event: PointerEvent) => {
    if (!held) return
    const at = pointOf(event)
    setHeld({ ...held, fx: at.x, fy: at.y, moved: held.moved || Math.hypot(at.x - held.sx, at.y - held.sy) > 0.3 })
  }
  const drop = () => {
    if (!held) return
    const others = placements.filter((p) => p.piece !== held.piece)
    if (!held.moved) {
      // Un tocco: un quarto di giro. Nella valigia si gira sul posto, se c'è spazio anche spostandolo di poco.
      const rot = (held.rot + 1) % 4
      if (held.from === 'bench') setBenchRot(benchRot.map((r, i) => (i === held.piece ? rot : r)))
      else {
        const old = placements.find((p) => p.piece === held.piece)!
        const tries = [0, -1, 1, -2].flatMap((dy) => [0, -1, 1, -2].map((dx) => ({ ...old, rot, x: old.x + dx, y: old.y + dy })))
        const fit = tries.find((p) => packed(data, [...others, p]))
        if (fit) update([...others, fit])
        else {
          update(others)
          setBenchRot(benchRot.map((r, i) => (i === held.piece ? rot : r)))
        }
      }
    } else {
      const spot = snapOf(data, held)
      if (packed(data, [...others, spot])) update([...others, spot])
      else {
        // Fuori dalla valigia, o sopra un altro pezzo: torna sul banco.
        update(others)
        setBenchRot(benchRot.map((r, i) => (i === held.piece ? held.rot : r)))
      }
    }
    setHeld(null)
  }

  const close = () => {
    if (locked) return
    setHeld(null)
    setClosing(true)
    sender.sendAfter(placements, CLOSE_MS + END_PAUSE_MS)
  }

  const dragging = held?.moved ? held : null
  const spot = dragging && snapOf(data, dragging)
  const fits = spot && packed(data, [...placements.filter((p) => p.piece !== spot.piece), spot])
  const shown = placements.filter((p) => p.piece !== dragging?.piece)
  const { value, free } = valueOf(data, placements)
  const hint = closing
    ? `Valigia chiusa: valore ${value}`
    : dragging
      ? fits
        ? 'Lascia qui'
        : 'Qui non entra'
      : placements.length === 0
        ? 'Trascina un pezzo nella valigia'
        : 'Tocca un pezzo per ruotarlo'

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} />
      <svg
        ref={svg}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className={`${board.board} ${css.table}`}
        role="img"
        aria-label={`Valigia con ${placements.length} pezzi, valore ${value}`}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={() => setHeld(null)}
      >
        <SuitcaseBody lid={closing}>
          {shown.map((p) => (
            <g key={p.piece} onPointerDown={(event) => grab(event, p.piece)} className={css.piece}>
              <Placed data={data} placements={[p]} />
            </g>
          ))}
          {spot && fits && (
            <PieceShape
              cells={rotated(data.pieces[spot.piece]!.cells, spot.rot)}
              index={spot.piece}
              value={data.pieces[spot.piece]!.value}
              x={GX + spot.x}
              y={GY + spot.y}
              ghost
            />
          )}
        </SuitcaseBody>
        <rect x={0} y={6} width={VIEW_W} height={4.5} rx={0.4} className={css.bench} />
        {data.pieces.map((piece, i) => {
          if (placements.some((p) => p.piece === i) || dragging?.piece === i) return null
          const cells = rotated(piece.cells, benchRot[i]!)
          const { w, h } = sizeOf(cells)
          const [sx, sy] = SLOTS[i]!
          return (
            <g key={i} onPointerDown={(event) => grab(event, i)} className={css.piece}>
              <rect x={sx} y={sy} width={SLOT} height={SLOT} fill="transparent" />
              <PieceShape
                cells={cells}
                index={i}
                value={piece.value}
                x={sx + (SLOT - w * BENCH_SCALE) / 2}
                y={sy + (SLOT - h * BENCH_SCALE) / 2}
                scale={BENCH_SCALE}
              />
            </g>
          )
        })}
        {dragging &&
          (() => {
            const cells = rotated(data.pieces[dragging.piece]!.cells, dragging.rot)
            const { w, h } = sizeOf(cells)
            return (
              <g className={css.lifted}>
                <PieceShape
                  cells={cells}
                  index={dragging.piece}
                  value={data.pieces[dragging.piece]!.value}
                  x={dragging.fx - w / 2}
                  y={dragging.fy - LIFT - h / 2}
                />
              </g>
            )
          })()}
      </svg>
      <p className={css.status}>
        <span>
          Valore <strong>{value}</strong>
        </span>
        <span>{freeText(free)}</span>
      </p>
      <p className={card.hint} aria-live="polite">
        {hint}
      </p>
      <Button onClick={close} disabled={locked}>
        Chiudi la valigia
      </Button>
      <FormError message={error} />
    </div>
  )
}

function Reveal({ done }: RoundRevealProps<SuitcaseData, Placement[]>) {
  const data = done.view
  const placements = done.move ?? []
  const { value, free } = valueOf(data, placements)
  return (
    <div className={card.result} role="status">
      <SuitcaseView data={data} placements={placements} label="La tua valigia" />
      <p className={card.title}>
        {placements.length === 0 ? 'Valigia vuota' : placements.map((p) => data.pieces[p.piece]!.value).join(' + ')}
      </p>
      <p>
        <span className={card.big}>Valore {value}</span> <span className={card.soft}>{freeText(free)}</span>
      </p>
    </div>
  )
}

const suitcaseRounds: RoundGame<SuitcaseData, Placement[]> = {
  stepLabel: () => 'Valigia',
  stepDetail: ({ view, move }) => `valore ${valueOf(view, move ?? []).value}`,
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(suitcaseRounds)

const Practice = makePractice<SuitcaseData, SuitcaseData, Placement[]>(suitcaseRounds, {
  generate: () => generateSuitcaseData(),
  view: (data) => data,
  limitsMs: () => [SUITCASE_LIMIT_MS],
  // Nella prova quattro pezzi, in una valigia quasi giusta.
  firstLevel: () => generateSuitcaseData(Math.random, 4),
  outcome: ([done]) => {
    if (!done) return 'Riprova'
    const best = bestSuitcase(done.view).value
    const { value } = valueOf(done.view, done.move ?? [])
    return value >= best ? `Valore ${value}: il massimo!` : `Valore ${value}, il massimo era ${best}`
  },
  retryLabel: 'Riprova con altri premi',
})

/** Lo schemino: trascina, un tocco ruota, si sommano i valori di quello che entra. */
const GUIDE: SuitcaseData = {
  pieces: [
    {
      value: 6,
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
        [1, 1],
      ],
    },
    {
      value: 5,
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
    },
    {
      value: 7,
      cells: [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 2],
      ],
    },
  ],
}
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      <li>
        <div className={css.tapping}>
          <svg viewBox="0.3 0 6.4 7.4" className={board.board} role="img" aria-label="Si trascina un pezzo nella valigia">
            <SuitcaseBody>
              <Placed data={GUIDE} placements={[{ piece: 1, rot: 0, x: 0, y: 0 }]} />
              <PieceShape cells={GUIDE.pieces[0]!.cells} index={0} value={6} x={GX + 2} y={GY + 1} ghost />
            </SuitcaseBody>
            <PieceShape cells={GUIDE.pieces[0]!.cells} index={0} value={6} x={GX + 2.3} y={GY + 3.4} />
          </svg>
          <Pointer className={css.finger} size={24} strokeWidth={2.4} aria-hidden="true" />
        </div>
        <span>Trascina dentro</span>
      </li>
      <li>
        <div className={css.rotate}>
          <svg viewBox="-0.2 -0.2 3.4 3.4" className={board.board} role="img" aria-label="Un tocco gira il pezzo">
            <PieceShape cells={rotated(GUIDE.pieces[2]!.cells, 1)} index={2} value={7} x={0} y={0.8} />
          </svg>
          <RotateCw className={css.turn} size={26} strokeWidth={2.6} aria-hidden="true" />
        </div>
        <span>Un tocco ruota</span>
      </li>
      <li>
        <SuitcaseView
          data={GUIDE}
          placements={[
            { piece: 1, rot: 0, x: 0, y: 0 },
            { piece: 0, rot: 0, x: 2, y: 0 },
            { piece: 2, rot: 1, x: 2, y: 2 },
          ]}
          label="Si sommano i valori: 5 più 6 più 7"
        />
        <span>5 + 6 + 7 = 18</span>
      </li>
    </ol>
  </figure>
)

type Entry = ChallengeEntryDto<SuitcaseMove>
/** Lo stesso pezzo sulle stesse caselle (anche girato in un modo che fa la stessa forma). */
const same = (data: SuitcaseData, a: Placement | undefined, b: Placement | undefined) => {
  const cells = (p: Placement | undefined) => (p ? JSON.stringify(cellsOf(data, p)) : null)
  return !!a && !!b && cells(a) === cells(b)
}

/** Le valigie una alla volta: si alterna la tua con quella di un amico e con la migliore, segnando i pezzi messi altrove. */
function Comparison({ results }: { results: VisibleResults<SuitcaseData, SuitcaseMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, mine, colorOf, nameOf } = rivals
  const best = bestSuitcase(data)
  const choices = [
    ...shown.map((entry) => ({ key: entry.player.id, name: nameOf(entry), color: colorOf(entry), placements: entry.move!.placements })),
    { key: 'best', name: 'La migliore', color: '#ffffff', placements: best.placements },
  ]
  const [chosen, setChosen] = useState(0)
  const pick = choices[Math.min(chosen, choices.length - 1)]!
  const base = mine?.move?.placements ?? []
  const marked = new Set(
    pick.placements
      .filter(
        (p) =>
          !same(
            data,
            p,
            base.find((q) => q.piece === p.piece),
          ),
      )
      .map((p) => p.piece),
  )
  const { value, free } = valueOf(data, pick.placements)
  return (
    <>
      <section className={card.section} aria-label="Le valigie a confronto">
        <h3>Le valigie a confronto</h3>
        <div className={css.tabs} role="tablist">
          {choices.map((choice, i) => (
            <button
              key={choice.key}
              type="button"
              role="tab"
              aria-selected={pick === choice}
              className={pick === choice ? css.tabOn : css.tab}
              onClick={() => setChosen(i)}
            >
              <Who color={choice.color} name={choice.name} />
            </button>
          ))}
        </div>
        <SuitcaseView
          data={data}
          placements={pick.placements}
          marked={pick.placements === base ? undefined : marked}
          label={`La valigia di ${pick.name}`}
        />
        <p className={css.status}>
          <span>
            Valore <strong>{value}</strong>
          </span>
          <span>{freeText(free)}</span>
        </p>
        {mine && pick.placements !== base && (
          <p className={css.legend}>Accesi i pezzi messi in modo diverso dal tuo; sbiaditi quelli uguali.</p>
        )}
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: 'valore' })}
        detail={(entry: Entry) => freeText(entry.move ? valueOf(data, entry.move.placements).free : COLS * ROWS)}
      />
    </>
  )
}

export const suitcaseClient: ClientGame<SuitcaseData, SuitcaseMove, SuitcaseData, Placement[]> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => `valore ${score}`,
  bestNote: (best) => `La valigia migliore valeva ${best}.`,
  moveName: { one: 'valigia', many: 'valigie' },
  tiebreakNote: 'A parità di valore sta davanti chi ha lasciato più caselle libere.',
}
