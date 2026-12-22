import type { CSSProperties, PointerEvent } from 'react'
import { beatAt, gradeOf, LANES, WINDOW, type BandData, type Mark, type Press, type Show } from '../../../../shared/band.ts'
import type { Guest } from '../fair/guests.ts'
import { LANE_COLORS, LANE_NAMES, Musician } from './Musician.tsx'
import css from './Stage.module.css'

/*
 * Il palco: tre fasci di luce, uno per musicista. Le note scendono lungo il fascio e vanno prese quando
 * entrano nel cerchio, sopra la testa di chi le suona. Tutto si ricava dal momento t: niente animazioni per conto
 * loro, così quello che si vede è sempre a tempo, anche senza audio.
 */

/** Quanti battiti ci mette una nota a scendere: quando il brano accelera, scende più in fretta. */
const FALL = 4
/** Per quanto si legge com'è andata una nota, e per quanto si muove il musicista. */
const VERDICT_MS = 520
const MOVE_MS = 260

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const verdictOf = (mark: Mark) => {
  if (mark.kind === 'presa') {
    const grade = gradeOf(mark.off)
    return { perfetta: 'Perfetta!', buona: 'Buona', presto: 'Presto', tardi: 'Tardi' }[grade]
  }
  return mark.kind === 'tenuta' ? 'Troppo corta' : mark.kind === 'saltata' ? 'Persa' : 'Stonata!'
}
const toneOf = (mark: Mark) =>
  mark.kind === 'presa' ? { perfetta: css.great, buona: css.good, presto: css.fair, tardi: css.fair }[gradeOf(mark.off)] : css.bad

type Props = {
  data: BandData
  t: number
  show: Show
  presses: readonly Press[]
  guestOf: (n: number) => Guest
  onDown: (event: PointerEvent, lane: number) => void
  onUp: (event: PointerEvent) => void
}

export function Stage({ data, t, show, presses, guestOf, onDown, onUp }: Props) {
  const beat = beatAt(data, t)
  // Il battito: 1 quando cade, poi si spegne. È il segnale da seguire a orecchie chiuse.
  const pulse = beat < 0 ? 0 : (1 - (beat % 1)) ** 2
  const intro = data.bars[0]!
  const count = t >= intro.at && t < data.bars[1]!.at ? Math.floor((t - intro.at) / intro.beat) + 1 : null

  /** Com'è andata ogni nota già arrivata. */
  const past = new Map<number, Mark>()
  const latest: (Mark | undefined)[] = [undefined, undefined, undefined]
  for (const mark of show.marks) {
    if (mark.note !== null) past.set(mark.note, mark)
    // Una nota lunga tenuta fino in fondo non dice altro: si è già letto com'era.
    if (mark.kind !== 'tenuta' || mark.part < 1) latest[mark.lane] = mark
  }

  return (
    <div className={css.stage} style={{ '--pulse': pulse } as CSSProperties} onContextMenu={(e) => e.preventDefault()}>
      <div className={css.floor} aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} style={{ opacity: (i + Math.floor(Math.max(0, beat))) % 2 ? 0.45 + 0.55 * pulse : 0.45 }} />
        ))}
      </div>
      <div className={css.lanes}>
        {Array.from({ length: LANES }, (_, lane) => {
          const color = LANE_COLORS[lane]!
          const pressed = presses.some(([l, down, up]) => l === lane && down <= t && up > t)
          const mark = latest[lane]
          const age = mark ? t - mark.time : Infinity
          const wrong = !!mark && toneOf(mark) === css.bad
          const kick = reducedMotion || age > MOVE_MS * 2 ? 0 : Math.exp(-age / 90)
          // Una nota lunga che si sta tenendo: il musicista continua a suonare.
          const sounding = data.notes.some((n, i) => {
            const m = past.get(i)
            return n.lane === lane && n.hold > 0 && m?.kind === 'presa' && pressed && t < n.at + n.hold
          })
          const blow = sounding ? 0.75 + 0.25 * Math.sin(t / 60) : wrong ? 0 : Math.min(1, Math.exp(-age / 160))
          return (
            <button
              key={lane}
              type="button"
              data-sound="none"
              data-lane={lane}
              aria-label={LANE_NAMES[lane]}
              className={css.lane}
              style={{ '--lane': color } as CSSProperties}
              onPointerDown={(e) => onDown(e, lane)}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onLostPointerCapture={onUp}
            >
              <span className={css.track}>
                <i className={css.beam} style={{ opacity: pressed ? 0.62 : 0.3 + 0.1 * pulse }} />
                <i className={pressed ? `${css.ring} ${css.on}` : css.ring} style={{ scale: 1 + 0.1 * pulse }} />
                {/* La parola sta dietro alle note: non copre mai quella che arriva. */}
                {mark && age < VERDICT_MS && (
                  <span
                    className={`${css.verdict} ${toneOf(mark)}`}
                    style={{ translate: `-50% ${-10 * Math.min(1, age / 120)}px`, opacity: Math.min(1, (VERDICT_MS - age) / 160) }}
                  >
                    {verdictOf(mark)}
                  </span>
                )}
                {data.notes.map((note, i) => {
                  if (note.lane !== lane || note.at + note.hold < t - WINDOW - 250) return null
                  const ahead = (beatAt(data, note.at) - beat) / FALL
                  if (ahead > 1.05) return null
                  const mine = past.get(i)
                  const holding = !!mine && mine.kind === 'presa' && note.hold > 0 && pressed
                  if (mine?.kind === 'presa' && !holding && !note.hold) return null
                  if (mine?.kind === 'tenuta' && mine.part === 1) return null
                  const lost = !!mine && !holding
                  const tail = note.hold ? (beatAt(data, note.at + note.hold) - beat) / FALL : ahead
                  // Mentre si tiene, la testa resta nel cerchio e la coda si accorcia.
                  const head = holding || (mine && !lost) ? Math.max(0, ahead) : ahead
                  if (note.hold && tail < 0 && lost) return null
                  return (
                    <span
                      key={i}
                      className={`${css.note} ${lost ? css.lost : ''} ${holding ? css.held : ''}`}
                      style={{ '--ahead': head } as CSSProperties}
                    >
                      {note.hold > 0 && <i className={css.tail} style={{ '--long': Math.max(0, tail - head) } as CSSProperties} />}
                      <i className={css.head} />
                    </span>
                  )
                })}
              </span>
              <span
                className={wrong && age < 420 ? `${css.player} ${css.off}` : css.player}
                style={{
                  transform: wrong
                    ? `rotate(${Math.sin(age / 26) * 11 * kick}deg)`
                    : `translateY(${reducedMotion ? 0 : -5 * pulse}%) scale(${1 + 0.13 * kick}, ${1 - 0.09 * kick})`,
                }}
              >
                <Musician avatar={guestOf(lane).avatar} lane={lane} blow={blow} />
              </span>
            </button>
          )
        })}
      </div>
      {count !== null && (
        <p className={css.count} style={{ scale: 1 + 0.35 * pulse }}>
          {count}
        </p>
      )}
    </div>
  )
}
