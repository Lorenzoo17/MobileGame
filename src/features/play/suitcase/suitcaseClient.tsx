import { Pointer, RotateCw } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  bestSuitcase,
  cellsIn,
  cellsOf,
  generateBox,
  generateSuitcaseData,
  levelsOf,
  packed,
  packingsOf,
  pointsOf,
  rotated,
  sizeOf,
  SUITCASE_LIMITS_MS,
  type Box,
  type Packing,
  type Placement,
  type SuitcaseData,
  type SuitcaseMove,
} from '../../../../shared/suitcase.ts'
import { play } from '../../../audio/engine.ts'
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
  type DoneRound,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import board from './SuitcaseBoard.module.css'
import { GX, GY, PieceShadow, PieceShape, Placed, SuitcaseBody, SuitcaseView } from './SuitcaseBoard.tsx'
import css from './suitcaseClient.module.css'

/** Il disegno è in caselle: la valigia in alto, il vassoio con i posti dei pezzi sotto. */
const VIEW_W = 7.2
const BENCH_SCALE = 0.5
const SLOT = 2.1
const GAP = 0.25
const BENCH_H = 2 * SLOT + 3 * GAP
/** Il pezzo preso sta un po' sopra il dito, così si vede dove va. */
const LIFT = 1.4

type Held = {
  piece: number
  rot: number
  fx: number
  fy: number
  sx: number
  sy: number
  moved: boolean
  from: 'bench' | 'case'
  /** Il centro del pezzo e la sua scala dove è stato preso: da lì parte l'animazione della presa. */
  ox: number
  oy: number
  s0: number
}

const freeText = (n: number) => `${n} ${n === 1 ? 'casella libera' : 'caselle libere'}`
const valueOf = (box: Box, placements: Placement[]) => packed(box, placements) ?? { value: 0, free: cellsIn(box) }
const limitOf = (round: number) => SUITCASE_LIMITS_MS[round] ?? SUITCASE_LIMITS_MS.at(-1)!
const resultOf = (box: Box, round: number, packing: Packing | null) =>
  pointsOf(box, limitOf(round), packing ?? { placements: [], ms: limitOf(round) }) ?? { value: 0, seconds: 0, points: 0 }

/** Il disegno di una valigia con il vassoio: dove sta la valigia e dove i posti dei pezzi. */
function layoutOf(box: Box) {
  const shift = (VIEW_W - box.cols) / 2 - GX
  const benchY = GY + box.rows + 0.85
  const n = box.pieces.length
  const top = n <= 4 ? 2 : 3
  const slots = box.pieces.map((_, i) => {
    const row = i < top ? 0 : 1
    const inRow = row === 0 ? top : n - top
    const at = row === 0 ? i : i - top
    const width = inRow * SLOT + (inRow - 1) * GAP
    return [(VIEW_W - width) / 2 + at * (SLOT + GAP), benchY + GAP + row * (SLOT + GAP)] as const
  })
  return { shift, benchY, slots, height: benchY + BENCH_H + 0.1 }
}

/** Dove andrebbe il pezzo lasciato lì: l'angolo in alto a sinistra, in caselle della valigia. */
function snapOf(box: Box, shift: number, held: Held) {
  const { w, h } = sizeOf(rotated(box.pieces[held.piece]!.cells, held.rot))
  return { piece: held.piece, rot: held.rot, x: Math.round(held.fx - w / 2 - GX - shift), y: Math.round(held.fy - LIFT - h / 2 - GY) }
}

/** L'ora del telefono, aggiornata ogni quarto di secondo: per i punti che si prendono chiudendo adesso. */
function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return now
}

function Play({ current, pending, error, onMove }: RoundPlayProps<Box, Packing>) {
  const box = current.view
  const { shift, benchY, slots, height } = layoutOf(box)
  const [placements, setPlacements] = useState<Placement[]>([])
  const [benchRot, setBenchRot] = useState(() => box.pieces.map(() => 0))
  const [turned, setTurned] = useState<number | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const [closing, setClosing] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const sender = useRoundSender<Packing>(onMove, current.endsAt, error)
  const locked = closing || pending || sender.sent.current
  const now = useNow()

  const update = (next: Placement[]) => {
    setPlacements(next)
    // Allo zero arriva la valigia com'è: il tempo è tutto passato.
    sender.latest.current = { placements: next, ms: current.limitMs }
  }
  const rotateOnBench = (piece: number, rot: number) => {
    setBenchRot(benchRot.map((r, i) => (i === piece ? rot : r)))
    setTurned(piece)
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
    play('suitcase.grab')
    const at = pointOf(event)
    const inCase = placements.find((p) => p.piece === piece)
    const rot = inCase?.rot ?? benchRot[piece]!
    const { w, h } = sizeOf(rotated(box.pieces[piece]!.cells, rot))
    const [ox, oy] = inCase
      ? [shift + GX + inCase.x + w / 2, GY + inCase.y + h / 2]
      : [slots[piece]![0] + SLOT / 2, slots[piece]![1] + SLOT / 2]
    setHeld({
      piece,
      rot,
      fx: at.x,
      fy: at.y,
      sx: at.x,
      sy: at.y,
      moved: false,
      from: inCase ? 'case' : 'bench',
      ox,
      oy,
      s0: inCase ? 1 : BENCH_SCALE,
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
      play('suitcase.turn')
      // Un tocco: un quarto di giro. Nella valigia si gira sul posto, se c'è spazio anche spostandolo di poco.
      const rot = (held.rot + 1) % 4
      if (held.from === 'bench') rotateOnBench(held.piece, rot)
      else {
        const old = placements.find((p) => p.piece === held.piece)!
        const tries = [0, -1, 1, -2].flatMap((dy) => [0, -1, 1, -2].map((dx) => ({ ...old, rot, x: old.x + dx, y: old.y + dy })))
        const fit = tries.find((p) => packed(box, [...others, p]))
        if (fit) update([...others, fit])
        else {
          update(others)
          rotateOnBench(held.piece, rot)
        }
      }
    } else {
      const spot = snapOf(box, shift, held)
      if (packed(box, [...others, spot])) {
        play('suitcase.place', { n: others.length })
        update([...others, spot])
      } else {
        play('suitcase.back')
        // Fuori dalla valigia, o sopra un altro pezzo: torna al suo posto sul vassoio.
        update(others)
        setBenchRot(benchRot.map((r, i) => (i === held.piece ? held.rot : r)))
        setTurned(null)
      }
    }
    setHeld(null)
  }

  // Si chiude e si manda subito: il tempo che conta è quello in cui la valigia arriva al server.
  const close = () => {
    if (locked) return
    setHeld(null)
    setClosing(true)
    play('suitcase.close')
    const ms = Math.round(current.limitMs - Math.max(0, current.endsAt - Date.now()))
    sender.send({ placements, ms: Math.max(0, Math.min(current.limitMs, ms)) })
  }

  const dragging = held?.moved ? held : null
  const pressed = held && !held.moved ? held.piece : null
  const spot = dragging && snapOf(box, shift, dragging)
  const fits = spot && packed(box, [...placements.filter((p) => p.piece !== spot.piece), spot])
  const shown = placements.filter((p) => p.piece !== dragging?.piece)
  const { value } = valueOf(box, placements)
  const seconds = placements.length > 0 ? Math.floor(Math.max(0, current.endsAt - now) / 1000) : 0

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} over={closing} />
      <svg
        ref={svg}
        viewBox={`0 0 ${VIEW_W} ${height}`}
        className={`${board.board} ${css.table}`}
        role="img"
        aria-label={`Valigia con ${placements.length} pezzi, valore ${value}`}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={() => setHeld(null)}
      >
        <g transform={`translate(${shift} 0)`}>
          <SuitcaseBody cols={box.cols} rows={box.rows} lid={closing}>
            {shown.map((p) => (
              <g
                key={`${p.piece}-${p.rot}-${p.x}-${p.y}`}
                onPointerDown={(event) => grab(event, p.piece)}
                className={`${css.piece} ${css.settle} ${pressed === p.piece ? css.pressed : ''}`}
              >
                <Placed box={box} placements={[p]} />
              </g>
            ))}
            {spot && fits && (
              <PieceShape
                cells={rotated(box.pieces[spot.piece]!.cells, spot.rot)}
                index={spot.piece}
                value={box.pieces[spot.piece]!.value}
                x={GX + spot.x}
                y={GY + spot.y}
                ghost
              />
            )}
          </SuitcaseBody>
        </g>
        <rect x={0.08} y={benchY} width={VIEW_W - 0.16} height={BENCH_H} rx={0.45} className={css.bench} />
        <rect x={0.22} y={benchY + 0.14} width={VIEW_W - 0.44} height={BENCH_H - 0.28} rx={0.34} className={css.benchEdge} />
        {box.pieces.map((piece, i) => {
          const [sx, sy] = slots[i]!
          const out = placements.some((p) => p.piece === i) || dragging?.piece === i
          const cells = rotated(piece.cells, benchRot[i]!)
          const { w, h } = sizeOf(cells)
          const px = sx + (SLOT - w * BENCH_SCALE) / 2
          const py = sy + (SLOT - h * BENCH_SCALE) / 2
          return (
            <g key={i}>
              <rect x={sx + 0.06} y={sy + 0.06} width={SLOT - 0.12} height={SLOT - 0.12} rx={0.3} className={css.plate} />
              <PieceShadow cells={cells} x={px} y={py} scale={BENCH_SCALE} />
              {!out && (
                <g
                  key={`${i}-${benchRot[i]}`}
                  onPointerDown={(event) => grab(event, i)}
                  className={`${css.piece} ${turned === i ? css.spin : css.back} ${pressed === i ? css.pressed : ''}`}
                >
                  <rect x={sx} y={sy} width={SLOT} height={SLOT} fill="transparent" />
                  <PieceShape cells={cells} index={i} value={piece.value} x={px} y={py} scale={BENCH_SCALE} />
                </g>
              )}
            </g>
          )
        })}
        {dragging &&
          (() => {
            const cells = rotated(box.pieces[dragging.piece]!.cells, dragging.rot)
            const { w, h } = sizeOf(cells)
            // La presa: il pezzo parte da dov'era, alla sua grandezza, e arriva sopra il dito.
            const from = {
              '--dx': `${dragging.ox - dragging.sx}px`,
              '--dy': `${dragging.oy - (dragging.sy - LIFT)}px`,
              '--s0': dragging.s0,
            } as CSSProperties
            return (
              <g transform={`translate(${dragging.fx} ${dragging.fy - LIFT})`} className={css.lifted}>
                <g className={css.lift} style={from}>
                  <PieceShape cells={cells} index={dragging.piece} value={box.pieces[dragging.piece]!.value} x={-w / 2} y={-h / 2} />
                </g>
              </g>
            )
          })()}
      </svg>
      <p className={css.status}>
        <span>
          Valore <strong>{value}</strong>
        </span>
        <span>
          Se chiudi ora <strong>{value * 10 + seconds}</strong> punti
        </span>
      </p>
      <Button data-sound="none" onClick={close} disabled={locked}>
        Chiudi la valigia
      </Button>
      <FormError message={error} />
    </div>
  )
}

function Reveal({ done, round }: RoundRevealProps<Box, Packing>) {
  const box = done.view
  const placements = done.move?.placements ?? []
  const { free } = valueOf(box, placements)
  const { value, seconds, points } = resultOf(box, round, done.move)
  const late = !done.move || done.move.ms >= limitOf(round)
  return (
    <div className={card.result} role="status">
      <SuitcaseView box={box} placements={placements} label="La tua valigia" shut />
      <p className={card.title}>
        {placements.length === 0 ? 'Valigia vuota' : placements.map((p) => box.pieces[p.piece]!.value).join(' + ')}
      </p>
      <p className={css.total}>
        <span className={card.big}>{points} punti</span>{' '}
        <span className={card.soft}>
          valore {value} × 10
          {late || placements.length === 0 ? (late ? ', tempo scaduto' : '') : ` + ${seconds} ${seconds === 1 ? 'secondo' : 'secondi'}`}
        </span>
      </p>
      <p className={card.soft}>{freeText(free)}</p>
    </div>
  )
}

const totalOf = (done: DoneRound<Box, Packing>[]) => done.reduce((sum, d, i) => sum + resultOf(d.view, i, d.move).points, 0)

const suitcaseRounds: RoundGame<Box, Packing> = {
  stepLabel: (round) => `Valigia ${round + 1}`,
  stepDetail: (done, round) => `${resultOf(done.view, round, done.move).points} punti`,
  Play,
  Reveal,
  nextLabel: 'Prossima valigia',
}

const Timed = makeTimed(suitcaseRounds)

const Practice = makePractice<SuitcaseData, Box, Packing>(suitcaseRounds, {
  generate: () => generateSuitcaseData(),
  view: (data, round) => data.levels[round]!,
  limitsMs: () => SUITCASE_LIMITS_MS,
  // Fuori dalla sala prove si prova solo la prima valigia: non serve preparare le altre.
  firstLevel: () => ({ levels: [generateBox(0)] }),
  outcome: (done) => {
    if (done.length === 0) return 'Riprova'
    const best = done.every((d) => valueOf(d.view, d.move?.placements ?? []).value >= bestSuitcase(d.view).value)
    return `${totalOf(done)} punti${best ? ': valigie perfette!' : ''}`
  },
  retryLabel: 'Riprova con altri premi',
})

/** Lo schemino: trascina, un tocco ruota, si sommano i valori di quello che entra. */
const GUIDE: Box = {
  cols: 5,
  rows: 4,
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
            <SuitcaseBody cols={GUIDE.cols} rows={GUIDE.rows}>
              <Placed box={GUIDE} placements={[{ piece: 1, rot: 0, x: 0, y: 0 }]} />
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
          box={GUIDE}
          placements={[
            { piece: 1, rot: 0, x: 0, y: 0 },
            { piece: 0, rot: 0, x: 2, y: 0 },
            { piece: 2, rot: 1, x: 2, y: 2 },
          ]}
          label="Valore 18 per 10, più i secondi rimasti"
        />
        <span>18 × 10 + secondi</span>
      </li>
    </ol>
  </figure>
)

type Entry = ChallengeEntryDto<SuitcaseMove>
/** Lo stesso pezzo sulle stesse caselle (anche girato in un modo che fa la stessa forma). */
const same = (box: Box, a: Placement | undefined, b: Placement | undefined) => {
  const cells = (p: Placement | undefined) => (p ? JSON.stringify(cellsOf(box, p)) : null)
  return !!a && !!b && cells(a) === cells(b)
}

/** Le valigie una alla volta: si sceglie quale valigia e di chi (la tua, quella di un amico, la migliore). */
function Comparison({ results }: { results: VisibleResults<SuitcaseData, SuitcaseMove> }) {
  const { entries, data } = results
  const boxes = levelsOf(data)
  const rivals = useRivals(entries)
  const { shown, mine, colorOf, nameOf } = rivals
  const [level, setLevel] = useState(0)
  const [chosen, setChosen] = useState(0)
  const at = Math.min(level, boxes.length - 1)
  const box = boxes[at]!
  const placementsOf = (move: SuitcaseMove | null | undefined) => (move ? (packingsOf(move)[at]?.placements ?? []) : [])
  const choices = [
    ...shown.map((entry) => ({ key: entry.player.id, name: nameOf(entry), color: colorOf(entry), placements: placementsOf(entry.move) })),
    { key: 'best', name: 'La migliore', color: '#ffffff', placements: bestSuitcase(box).placements },
  ]
  const pick = choices[Math.min(chosen, choices.length - 1)]!
  const base = placementsOf(mine?.move)
  const isMine = !!mine && pick.key === mine.player.id
  const marked = new Set(
    pick.placements
      .filter(
        (p) =>
          !same(
            box,
            p,
            base.find((q) => q.piece === p.piece),
          ),
      )
      .map((p) => p.piece),
  )
  const { value, free } = valueOf(box, pick.placements)
  return (
    <>
      <section className={card.section} aria-label="Le valigie a confronto">
        <h3>Le valigie a confronto</h3>
        {boxes.length > 1 && (
          <div className={css.tabs} role="tablist" aria-label="Quale valigia">
            {boxes.map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === at}
                className={i === at ? css.tabOn : css.tab}
                onClick={() => setLevel(i)}
              >
                Valigia {i + 1}
              </button>
            ))}
          </div>
        )}
        <div className={css.tabs} role="tablist" aria-label="Di chi">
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
          box={box}
          placements={pick.placements}
          marked={isMine || !mine ? undefined : marked}
          label={`La valigia ${at + 1} di ${pick.name}`}
        />
        <p className={css.status}>
          <span>
            Valore <strong>{value}</strong>
          </span>
          <span>{freeText(free)}</span>
        </p>
        {mine && !isMine && <p className={css.legend}>Accesi i pezzi messi in modo diverso dal tuo; sbiaditi quelli uguali.</p>}
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: 'punti' })}
        detail={(entry: Entry) => {
          const packings = entry.move ? packingsOf(entry.move) : []
          const total = packings.reduce((sum, p, i) => sum + (boxes[i] ? valueOf(boxes[i], p.placements).value : 0), 0)
          return `valore ${total}`
        }}
      />
    </>
  )
}

export const suitcaseClient: ClientGame<SuitcaseData, SuitcaseMove, Box, Packing> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => `${score} punti`,
  // Solo per le sfide nate con una valigia sola: allora il massimo era il valore.
  bestNote: (best) => `La valigia migliore valeva ${best}.`,
  moveName: { one: 'valigia', many: 'valigie' },
  tiebreakNote: 'A parità di punti sta davanti chi ha chiuso le valigie prima.',
}
