import { Pointer } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  buildTower,
  generateTowerData,
  LAND_MS,
  LEAD_MS,
  nextAppearance,
  slideAt,
  slideStart,
  standing,
  swingX,
  TOWER_LIMITS_MS,
  type Landing,
  type TowerData,
  type TowerLevel,
  type TowerMove,
} from '../../../../shared/tower.ts'
import { play } from '../../../audio/engine.ts'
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
import css from './towerClient.module.css'
import { SLIP_MS, STILL_VIEW, TowerScene } from './TowerScene.tsx'

/** Dopo l'ultimo premio, o dopo il crollo, si resta un attimo a guardare la torre. */
const END_PAUSE_MS = 1_300
/** Quando la pedana comincia a scorrere, un avviso lo dice. */
const WARN_MS = 1_800

export const prizesText = (n: number, of?: number) => `${n} ${n === 1 ? 'premio' : 'premi'}${of === undefined ? '' : ` su ${of}`}`
/** Il margine in decimi di unità, a parole. */
export const marginText = (tenths: number) => (tenths / 10).toFixed(1).replace('.', ',')

const marginOf = (landings: Landing[]) => {
  const up = standing(landings)
  return up.length ? Math.round(10 * Math.min(...up.map((l) => l.margin))) : 0
}
const upIn = (level: TowerLevel, drops: number[] | null) => standing(buildTower(level, drops ?? []) ?? []).length

/** I rombi della torre, come le pedane del Rullo: pieni i premi in piedi, vuoti quelli che mancano. */
function Progress({ total, up, now }: { total: number; up: number; now: number | null }) {
  return (
    <span className={css.prizes} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < up ? css.upPrize : i === now ? css.nowPrize : undefined} />
      ))}
    </span>
  )
}

/** La gru porta un premio alla volta; un tocco lo lascia cadere. Si va avanti finché la torre regge. */
function Play({ current, round, pending, error, onMove }: RoundPlayProps<TowerLevel, number[]>) {
  const level = current.view
  const total = level.prizes.length
  const startedAt = current.endsAt - current.limitMs
  const [now, setNow] = useState(() => Date.now())
  const [drops, setDrops] = useState<number[]>([])
  const sender = useRoundSender<number[]>(onMove, current.endsAt, error)
  const landings = buildTower(level, drops) ?? []
  const last = landings.at(-1)
  const fell = !!last && !last.ok
  const over = fell || drops.length === total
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
  const prize = level.prizes[index]
  useEffect(() => {
    if (ready) play('tower.crane')
  }, [ready])

  const drop = () => {
    if (!ready || !prize) return
    const at = Math.round(Date.now() - startedAt)
    const next = [...drops, at]
    setDrops(next)
    sender.latest.current = next
    const tower = buildTower(level, next)!
    play('tower.drop')
    if (!tower.at(-1)!.ok) {
      play('tower.fall', { after: LAND_MS })
      play('game.over', { after: LAND_MS + 1_100 })
      sender.sendAfter(next, LAND_MS + SLIP_MS + END_PAUSE_MS)
      return
    }
    play('tower.land', { n: next.length - 1, after: LAND_MS })
    if (next.length === total) {
      play('game.win', { after: LAND_MS + 200 })
      sender.sendAfter(next, LAND_MS + END_PAUSE_MS)
    }
  }

  const lastDrop = drops.at(-1)
  const sinceDrop = lastDrop === undefined ? Infinity : ms - lastDrop
  const falling =
    last && lastDrop !== undefined && sinceDrop < LAND_MS + SLIP_MS
      ? { index: landings.length - 1, x: swingX(level.prizes[landings.length - 1]!, lastDrop - last.appearedAt), ms: sinceDrop }
      : null
  const landed = sinceDrop >= LAND_MS
  const up = standing(landings).length - (last?.ok && !landed ? 1 : 0)
  const sliding = level.slide !== null
  // Da quando scorre la pedana: dall'inizio nell'ultima torre, dal quarto premio nella seconda.
  const start = slideStart(level, drops)
  const warning = ms >= start && ms < Math.max(start, LEAD_MS) + WARN_MS
  const banner = over && landed ? (fell ? 'Caduto!' : 'Torre completa!') : warning ? 'Occhio: la pedana scorre!' : null
  const hint = over
    ? fell
      ? 'La torre si ferma qui.'
      : 'Tutti i premi in piedi!'
    : ready
      ? 'Tocca per lasciarlo cadere'
      : 'Arriva il prossimo premio…'

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} over={over} />
      <p className={css.status}>
        <Progress total={total} up={up} now={over ? null : index} />
        <span>
          Torre {round + 1} · {up}/{total}
        </span>
      </p>
      <div className={css.stage}>
        <div className={css.enter}>
          <button
            type="button"
            className={css.drop}
            data-sound="none"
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
              prizes={level.prizes}
              landings={landings}
              slide={slideAt(level, ms, start)}
              sliding={sliding}
              swinging={ready && prize ? { prize, x: swingX(prize, ms - appear) } : null}
              falling={falling}
              label={`Torre ${round + 1}: ${prizesText(up)} in piedi`}
            />
          </button>
        </div>
        {banner && (
          <p key={banner} className={css.banner}>
            {banner}
          </p>
        )}
      </div>
      <p className={`${card.hint} ${css.below}`} aria-live="polite">
        {hint}
      </p>
      <FormError message={error} />
    </div>
  )
}

/** La torre finita, con il premio caduto fermo sul bordo. */
function Reveal({ done, round }: RoundRevealProps<TowerLevel, number[]>) {
  const level = done.view
  const landings = buildTower(level, done.move ?? []) ?? []
  const up = standing(landings).length
  const fell = landings.some((l) => !l.ok)
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <TowerScene
          prizes={level.prizes}
          landings={landings}
          sliding={level.slide !== null}
          frozenMiss
          viewBox={STILL_VIEW}
          label={`La torre ${round + 1}: ${prizesText(up)} in piedi`}
        />
      </div>
      <p className={card.title}>
        {up === level.prizes.length ? 'Torre completa!' : fell ? 'Il cerchio rosso è dove il punto ha mancato il ripiano' : 'Tempo scaduto'}
      </p>
      <p>
        <span className={card.big}>{prizesText(up)}</span> <span className={card.soft}>in piedi su {level.prizes.length}</span>
      </p>
      {up > 0 && <p className={card.soft}>Appoggio più stretto: margine {marginText(marginOf(landings))}</p>}
    </div>
  )
}

const towerRounds: RoundGame<TowerLevel, number[]> = {
  stepLabel: (i) => `Torre ${i + 1}`,
  stepDetail: ({ view, move }) => `${upIn(view, move)} su ${view.prizes.length}`,
  Play,
  Reveal,
  nextLabel: 'Prossima torre',
  // Senza fine: la partita finisce con la prima torre non completa.
  over: ({ view, move }) => upIn(view, move) < view.prizes.length,
  sofar: (done) => prizesText(done.reduce((sum, d) => sum + upIn(d.view, d.move), 0)),
}

const Timed = makeTimed(towerRounds)

const Practice = makePractice<TowerData, TowerLevel, number[]>(towerRounds, {
  generate: () => generateTowerData(),
  view: (data, round) => data.levels[round]!,
  limitsMs: () => TOWER_LIMITS_MS,
  outcome: (done: DoneRound<TowerLevel, number[]>[]) => {
    const up = done.reduce((sum, d) => sum + upIn(d.view, d.move), 0)
    return `Torre ${done.length}: ${prizesText(up)} in piedi`
  },
  retryLabel: 'Riprova con altri premi',
})

/** Lo schemino: il punto giallo sul ripiano regge, nel vuoto cade. */
const GUIDE = generateTowerData(() => 0.5).levels[0]!.prizes.slice(0, 3)
const GUIDE_VIEW = '18 72 66 80'
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      <li>
        <div className={css.tapping}>
          <TowerScene
            prizes={GUIDE}
            landings={[{ x: 0, margin: 10, ok: true, appearedAt: 0 }]}
            swinging={{ prize: GUIDE[1]!, x: 58 }}
            viewBox={GUIDE_VIEW}
            hang={100}
            label="Un premio appeso alla gru sopra la torre"
          />
          <Pointer className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />
        </div>
        <span>Tocca: scende</span>
      </li>
      <li>
        <TowerScene
          prizes={GUIDE}
          landings={[
            { x: 0, margin: 10, ok: true, appearedAt: 0 },
            { x: 8, margin: 3, ok: true, appearedAt: 0 },
          ]}
          viewBox={GUIDE_VIEW}
          label="Il punto giallo è sul ripiano: regge"
        />
        <span>Sul ripiano: regge</span>
      </li>
      <li>
        <TowerScene
          prizes={GUIDE}
          landings={[
            { x: 0, margin: 10, ok: true, appearedAt: 0 },
            { x: 17, margin: -3, ok: false, appearedAt: 0 },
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

/** Fino a quale torre è arrivato un giocatore: quella dove è caduto il primo premio (o l'ultima, se le ha fatte tutte). */
const reached = (data: TowerData, move: TowerMove) => {
  const i = data.levels.findIndex((level, j) => upIn(level, move.drops[j] ?? []) < level.prizes.length)
  return i < 0 ? data.levels.length : i + 1
}

/** Per ogni giocatore le sue ultime torri (al massimo tre), ferme un istante prima del crollo. */
function Comparison({ results }: { results: VisibleResults<TowerData, TowerMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  return (
    <>
      <section className={card.section} aria-label="Le torri">
        <h3>Le torri, un attimo prima del crollo</h3>
        <div className={css.towers}>
          {shown.map((entry) => (
            <figure key={entry.player.id} className={css.tower} style={{ borderColor: colorOf(entry) }}>
              <div className={css.trio}>
                {data.levels.slice(0, reached(data, entry.move!)).map((level, i, played) => {
                  if (i < played.length - 3) return null
                  const landings = buildTower(level, entry.move!.drops[i] ?? []) ?? []
                  return (
                    <TowerScene
                      key={i}
                      prizes={level.prizes}
                      landings={landings}
                      sliding={level.slide !== null}
                      frozenMiss
                      viewBox={STILL_VIEW}
                      label={`Torre ${i + 1} di ${nameOf(entry)}: ${prizesText(standing(landings).length, level.prizes.length)}`}
                    />
                  )
                })}
              </div>
              <figcaption>
                <Who color={colorOf(entry)} name={nameOf(entry)} />
                <span>
                  Torre {reached(data, entry.move!)} · {prizesText(entry.score)}
                </span>
              </figcaption>
            </figure>
          ))}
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

export const towerClient: ClientGame<TowerData, TowerMove, TowerLevel, number[]> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => prizesText(score),
  moveName: { one: 'torre', many: 'torri' },
  tiebreakNote: 'A parità di premi sta davanti chi ha lasciato più margine nell’appoggio più precario.',
}
