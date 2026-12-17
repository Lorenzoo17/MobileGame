import { Pointer, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  generateLightsData,
  cleared,
  hitsOf,
  LIGHTS_LIMITS_MS,
  roundOf,
  type LightsData,
  type LightsMove,
  type LightsRound,
} from '../../../../shared/lights.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../../components/Button.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, PracticeProps, TimedPlayProps, VisibleResults } from '../games/types.ts'
import practice from '../PracticePage.module.css'
import styles from '../ResultsPage.module.css'
import css from './lightsClient.module.css'
import { LightsBoard } from './LightsBoard.tsx'
import { LightsGame, lightsOf, lightsText, type CurrentRound, type DoneRound } from './LightsGame.tsx'
import { Strip } from './Strip.tsx'

/** La sfida ufficiale: le sequenze e il tempo li dà il server, una alla volta. */
function Timed({ attempt, pending, error, onNext, onMove, end }: TimedPlayProps<LightsRound, number[]>) {
  const { current: now } = attempt
  // Il tempo che resta arriva dal server: si conta da quando è arrivata la risposta, con l'orologio del telefono.
  const current = useMemo<CurrentRound | null>(
    () => now && { round: now.view, limitMs: now.limitMs, endsAt: Date.now() + now.remainingMs },
    [now],
  )
  return (
    <LightsGame
      total={attempt.total}
      done={attempt.done.map((d) => ({ round: d.view, taps: d.move }))}
      current={current}
      pending={pending}
      error={error}
      forfeit={attempt.forfeit}
      ended={attempt.finished}
      onNext={onNext}
      onMove={onMove}
      end={end}
    />
  )
}

/**
 * La prova libera ha solo la prima sequenza, sempre nuova: le altre si scoprono nella sfida vera
 * (nella sala prove si va avanti senza fine, come nella sfida).
 */
const startOf = (data: LightsData, i: number): CurrentRound => ({
  round: roundOf(data, i)!,
  limitMs: LIGHTS_LIMITS_MS[i]!,
  endsAt: Date.now() + LIGHTS_LIMITS_MS[i]!,
})

function Practice({ home, homeLabel = 'Vai alla sfida di oggi', full = false }: PracticeProps) {
  const [data, setData] = useState(generateLightsData)
  const total = full ? data.sequences.length : 1
  const [current, setCurrent] = useState<CurrentRound | null>(() => startOf(data, 0))
  const [done, setDone] = useState<DoneRound[]>([])
  const [attempt, setAttempt] = useState(1)
  const lights = done.reduce((sum, d) => sum + lightsOf(d), 0)
  const first = done[0]
  const allLit = !!first && lightsOf(first) === first.round.flashes

  const restart = () => {
    const fresh = generateLightsData()
    setData(fresh)
    setDone([])
    setCurrent(startOf(fresh, 0))
    setAttempt((n) => n + 1)
  }

  const end = (
    <div className={practice.outcome} role="status">
      <h2>
        {full
          ? `Livello ${done.length}: ${lightsText(lights)}`
          : allLit
            ? 'Tutte accese!'
            : `${lightsText(lights, data.sequences[0]!.length)}: riprova`}
      </h2>
      <ButtonLink to={home} replace>
        {homeLabel}
      </ButtonLink>
      <Button variant="secondary" onClick={restart}>
        Riprova con altri lampi
      </Button>
    </div>
  )

  return (
    <LightsGame
      key={attempt}
      total={total}
      done={done}
      current={current}
      onNext={() => setCurrent(startOf(data, done.length))}
      onMove={(taps) => {
        if (!current) return
        setDone([...done, { round: current.round, taps }])
        setCurrent(null)
      }}
      end={end}
    />
  )
}

/** Lo schemino delle regole: guardi i lampi, tocchi nello stesso ordine; e il tempo corre. */
const Guide = () => (
  <figure className={css.guide}>
    <ol className={css.steps}>
      <li>
        <div inert>
          <LightsBoard lit={1} small label="Una faccia accesa sull'insegna" />
        </div>
        <span>Guarda i lampi</span>
      </li>
      <li>
        <div inert className={css.tapping}>
          <LightsBoard lit={4} small label="Si tocca la faccia che si era accesa" />
          <Pointer className={css.finger} size={30} strokeWidth={2.4} aria-hidden="true" />
        </div>
        <span>Toccale nello stesso ordine</span>
      </li>
      <li>
        <div className={css.clock} aria-hidden="true">
          <Timer size={44} strokeWidth={2.4} />
        </div>
        <span>Un livello dopo l’altro, sempre più veloci: al primo errore è finita</span>
      </li>
    </ol>
  </figure>
)

type Entry = ChallengeEntryDto<LightsMove>
const SAME_COLOR = '#ffffff'

/** Fino a quale sequenza è arrivato un giocatore: quella del primo errore (o l'ultima, se le ha fatte tutte). */
const reached = (data: LightsData, move: LightsMove) => {
  const i = data.sequences.findIndex((sequence, s) => !cleared(sequence, move.taps[s] ?? []))
  return i < 0 ? data.sequences.length : i + 1
}

/** Il primo lampo sbagliato da tutti quelli che hanno giocato (almeno in due): lì l'insegna fa l'occhiolino. */
function firstCommonError(data: LightsData, entries: Entry[]) {
  const played = entries.filter((e) => e.move && !e.forfeit)
  if (played.length < 2) return null
  for (const [s, sequence] of data.sequences.entries()) {
    const misses = played.map((e) => hitsOf(sequence, e.move!.taps[s] ?? []))
    const i = sequence.findIndex((_, j) => misses.every((hits) => !hits[j]))
    if (i >= 0) return { sequence: s, flash: i }
  }
  return null
}

/** Le sequenze giuste con sotto i tocchi di due persone; si sceglie con chi confrontarsi. */
function Comparison({ results }: { results: VisibleResults<LightsData, LightsMove> }) {
  const me = useCurrentUser()
  const { entries, data } = results
  const mine = entries.find((e) => e.player.id === me.id)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const rival = entries.find((e) => e.player.id === chosenId) ?? entries.find((e) => e !== mine && e.move)
  const shown = [mine, rival].filter((e): e is Entry => !!e?.move)
  const myColor = mine && AVATAR_FILL[mine.player.avatar.color]
  const colorOf = (entry: Entry) => {
    const fill = AVATAR_FILL[entry.player.avatar.color]
    return entry !== mine && fill === myColor ? SAME_COLOR : fill
  }
  const wink = firstCommonError(data, entries)

  return (
    <>
      <div className={css.sequences}>
        {data.sequences.slice(0, Math.max(1, ...shown.map((e) => reached(data, e.move!)))).map((sequence, s) => (
          <section key={s} className={css.sequence} aria-label={`Livello ${s + 1}`}>
            <h3>
              Livello {s + 1} · {sequence.length} lampi
            </h3>
            <Strip
              sequence={sequence}
              wink={wink?.sequence === s ? wink.flash : undefined}
              rows={shown
                .filter((e) => s < reached(data, e.move!))
                .map((e) => ({
                  id: e.player.id,
                  label: e === mine ? 'Tu' : e.player.name,
                  taps: e.move!.taps[s] ?? [],
                  color: colorOf(e),
                }))}
            />
            {wink?.sequence === s && <p className={css.wink}>Qui avete sbagliato tutti: l’insegna vi fa l’occhiolino.</p>}
          </section>
        ))}
      </div>
      <ol className={styles.list}>
        {entries.map((entry) => {
          const isMine = entry === mine
          const color = shown.includes(entry) ? colorOf(entry) : undefined
          return (
            <li key={entry.player.id}>
              <button
                type="button"
                className={styles.entry}
                style={color ? { boxShadow: `inset 0 0 0 4px ${color}, 0 0 0 2px #1d1445` } : undefined}
                disabled={isMine || !entry.move}
                aria-pressed={isMine ? undefined : entry === rival}
                onClick={() => setChosenId(entry.player.id)}
              >
                <span className={styles.position}>{entry.position}</span>
                <Avatar avatar={entry.player.avatar} size={44} />
                <span>
                  <span className={styles.name}>{isMine ? 'Tu' : entry.player.name}</span>
                  <span className={styles.detail}>
                    <span>+{entry.points} punti</span>
                    {entry.forfeit ? <span>ha abbandonato</span> : <span>fino al livello {reached(data, entry.move!)}</span>}
                  </span>
                </span>
                <span className={css.score}>
                  {entry.forfeit ? (
                    <span className={css.lost}>persa</span>
                  ) : (
                    <>
                      <span className={styles.score}>{entry.score}</span>
                      <span className={css.unit}>{entry.score === 1 ? 'luce' : 'luci'}</span>
                    </>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export const lightsClient: ClientGame<LightsData, LightsMove, LightsRound, number[]> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => lightsText(score),
  moveName: { one: 'sequenza', many: 'sequenze' },
  tiebreakNote: 'A parità di luci si è pari merito.',
}
