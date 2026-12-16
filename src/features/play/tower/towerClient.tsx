import { Pointer } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  buildTower,
  generateTowerData,
  nextAppearance,
  PRIZES,
  standing,
  swingX,
  TOWER_LIMIT_MS,
  type Landing,
  type TowerData,
  type TowerMove,
} from '../../../../shared/tower.ts'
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
import css from './towerClient.module.css'
import { TowerScene } from './TowerScene.tsx'

/** Quanto dura la caduta disegnata (quella di un premio che manca il ripiano dura di più). */
const FALL_MS = 500
const MISS_MS = 1_100
/** Dopo l'ultimo premio si resta un attimo a guardare la torre. */
const END_PAUSE_MS = 1_300

export const prizesText = (n: number, of?: number) => `${n} ${n === 1 ? 'premio' : 'premi'}${of === undefined ? '' : ` su ${of}`}`
/** Il margine in decimi di unità, a parole. */
export const marginText = (tenths: number) => (tenths / 10).toFixed(1).replace('.', ',')

const marginOf = (landings: Landing[]) => {
  const up = standing(landings)
  return up.length ? Math.round(10 * Math.min(...up.map((l) => l.margin))) : 0
}

/** La gru porta un premio alla volta; un tocco lo lascia cadere. Si va avanti finché la torre regge. */
function Play({ current, pending, error, onMove }: RoundPlayProps<TowerData, number[]>) {
  const data = current.view
  const total = data.prizes.length
  const startedAt = current.endsAt - current.limitMs
  const [now, setNow] = useState(() => Date.now())
  const [drops, setDrops] = useState<number[]>([])
  const sender = useRoundSender<number[]>(onMove, current.endsAt, error)
  const landings = buildTower(data, drops) ?? []
  const last = landings.at(-1)
  const over = (last && !last.ok) || drops.length === total
  const ms = now - startedAt

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const index = drops.length
  const appear = nextAppearance(drops)
  const ready = !over && ms >= appear && !sender.sent.current
  const prize = data.prizes[index]

  const drop = () => {
    if (!ready || !prize) return
    const at = Math.round(Date.now() - startedAt)
    const next = [...drops, at]
    setDrops(next)
    sender.latest.current = next
    const tower = buildTower(data, next)!
    const fell = !tower.at(-1)!.ok
    if (fell) sender.sendAfter(next, MISS_MS + 700)
    else if (next.length === total) sender.sendAfter(next, FALL_MS + END_PAUSE_MS)
  }

  const lastDrop = drops.at(-1)
  const sinceDrop = lastDrop === undefined ? Infinity : ms - lastDrop
  const fallLength = last && !last.ok ? MISS_MS : FALL_MS
  const falling = last && sinceDrop < fallLength ? { index: landings.length - 1, progress: sinceDrop / fallLength } : null
  const hint = over
    ? last && !last.ok
      ? 'Caduto! La torre si ferma qui.'
      : 'Torre completa!'
    : ready
      ? `Premio ${index + 1} di ${total}: tocca per lasciarlo cadere`
      : 'Arriva il prossimo premio…'

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} />
      <button
        type="button"
        className={css.drop}
        onPointerDown={(event) => {
          event.preventDefault()
          drop()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            drop()
          }
        }}
        disabled={pending || over}
        aria-label="Lascia cadere il premio"
      >
        <TowerScene
          prizes={data.prizes}
          landings={landings}
          swinging={ready && prize ? { prize, x: swingX(prize, ms - appear) } : null}
          falling={falling}
          label={`Torre di ${prizesText(standing(landings).length)}`}
        />
      </button>
      <p className={card.hint} aria-live="polite">
        {hint}
      </p>
      <FormError message={error} />
    </div>
  )
}

/** La torre finita, con il premio caduto fermo sul bordo. */
function Reveal({ done }: RoundRevealProps<TowerData, number[]>) {
  const data = done.view
  const landings = buildTower(data, done.move ?? []) ?? []
  const up = standing(landings).length
  const fell = landings.some((l) => !l.ok)
  return (
    <div className={card.result} role="status">
      <div className={css.small}>
        <TowerScene prizes={data.prizes} landings={landings} frozenMiss label={`La torre: ${prizesText(up)} in piedi`} />
      </div>
      <p className={card.title}>
        {up === data.prizes.length ? 'Torre completa!' : fell ? 'Il cerchio rosso è dove il punto ha mancato il ripiano' : 'Tempo scaduto'}
      </p>
      <p>
        <span className={card.big}>{prizesText(up)}</span> <span className={card.soft}>in piedi su {data.prizes.length}</span>
      </p>
      {up > 0 && <p className={card.soft}>Appoggio più stretto: margine {marginText(marginOf(landings))}</p>}
    </div>
  )
}

const towerRounds: RoundGame<TowerData, number[]> = {
  stepLabel: () => 'Torre',
  stepDetail: ({ view, move }) => prizesText(standing(buildTower(view, move ?? []) ?? []).length, view.prizes.length),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(towerRounds)

const Practice = makePractice<TowerData, TowerData, number[]>(towerRounds, {
  generate: () => generateTowerData(),
  view: (data) => data,
  limitsMs: () => [TOWER_LIMIT_MS],
  firstLevel: (data) => ({ prizes: data.prizes.slice(0, 3) }),
  outcome: ([done]) => {
    const up = done ? standing(buildTower(done.view, done.move ?? []) ?? []).length : 0
    const total = done?.view.prizes.length ?? PRIZES
    return up === total ? 'Torre completa!' : `${prizesText(up, total)}: riprova`
  },
  retryLabel: 'Riprova con altri premi',
})

/** Lo schemino: il punto giallo sul ripiano regge, nel vuoto cade. */
const GUIDE = generateTowerData(() => 0.5).prizes.slice(0, 3)
const GUIDE_VIEW = '22 82 56 68'
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      <li>
        <div className={css.tapping}>
          <TowerScene
            prizes={GUIDE}
            landings={[{ x: 50, margin: 10, ok: true, appearedAt: 0 }]}
            swinging={{ prize: GUIDE[1]!, x: 58 }}
            viewBox={GUIDE_VIEW}
            hang={104}
            label="Un premio appeso alla gru sopra la torre"
          />
          <Pointer className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />
        </div>
        <span>Tocca per lasciarlo cadere</span>
      </li>
      <li>
        <TowerScene
          prizes={GUIDE}
          landings={[
            { x: 50, margin: 10, ok: true, appearedAt: 0 },
            { x: 57, margin: 3, ok: true, appearedAt: 0 },
          ]}
          viewBox={GUIDE_VIEW}
          label="Il punto giallo è sul ripiano: regge"
        />
        <span>Punto giallo sul ripiano: regge</span>
      </li>
      <li>
        <TowerScene
          prizes={GUIDE}
          landings={[
            { x: 50, margin: 10, ok: true, appearedAt: 0 },
            { x: 64, margin: -3, ok: false, appearedAt: 0 },
          ]}
          frozenMiss
          viewBox={GUIDE_VIEW}
          label="Il punto giallo è nel vuoto: il premio cade"
        />
        <span>Nel vuoto: cade</span>
      </li>
    </ol>
  </figure>
)

type Entry = ChallengeEntryDto<TowerMove>

/** Le due torri una accanto all'altra, ferme un istante prima del crollo. */
function Comparison({ results }: { results: VisibleResults<TowerData, TowerMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  return (
    <>
      <section className={card.section} aria-label="Le torri">
        <h3>Le torri, un attimo prima del crollo</h3>
        <div className={css.towers}>
          {shown.map((entry) => {
            const landings = buildTower(data, entry.move!.drops) ?? []
            return (
              <figure key={entry.player.id} className={css.tower} style={{ borderColor: colorOf(entry) }}>
                <TowerScene prizes={data.prizes} landings={landings} frozenMiss label={`La torre di ${nameOf(entry)}`} />
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{prizesText(standing(landings).length)}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'premio' : 'premi' })}
        detail={(entry: Entry) => (entry.score > 0 ? `margine più stretto ${marginText(entry.tiebreak)}` : 'nessun premio in piedi')}
      />
    </>
  )
}

export const towerClient: ClientGame<TowerData, TowerMove, TowerData, number[]> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => prizesText(score),
  bestNote: (best) => `Si potevano impilare ${prizesText(best)}.`,
  moveName: { one: 'torre', many: 'torri' },
  tiebreakNote: 'A parità di premi sta davanti chi ha lasciato più margine nell’appoggio più precario.',
}
