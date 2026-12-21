import { Hand, Heart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChallengeEntryDto, PlayerDto } from '../../../../shared/api.ts'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../../../shared/avatar.ts'
import {
  canTap,
  countGelato,
  GELATO_LIMIT_MS,
  generateGelatoData,
  LIVES,
  matching,
  OPENING,
  replay,
  step,
  tap,
  TICK_MS,
  type GelatoData,
  type GelatoMove,
  type Shop,
  type Tap,
} from '../../../../shared/gelato.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { useMaybeOpenGroup } from '../../groups/GroupLayout.tsx'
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
import { Cone, orderText, Tub } from './Cone.tsx'
import css from './gelatoClient.module.css'
import { Parlour, type Guest } from './Parlour.tsx'

/** Perso il terzo cliente si resta un attimo a guardare. */
const END_PAUSE_MS = 1_500
const NO_MOVE: GelatoMove = { taps: [] }

const pointsText = (n: number) => `${n} ${n === 1 ? 'punto' : 'punti'}`
const servedText = (n: number) => (n === 1 ? '1 gelato servito' : `${n} gelati serviti`)
const scoreOf = (data: GelatoData, move: GelatoMove | null) => countGelato(data, move ?? NO_MOVE)?.score ?? 0

/** I passanti che completano la fila quando gli amici sono pochi. */
const STRANGERS: Guest[] = AVATAR_SHAPES.map((shape, i) => ({
  avatar: { shape, color: AVATAR_COLORS[(i * 3 + 1) % AVATAR_COLORS.length]! },
}))
const ENOUGH = 5

/** I clienti sono gli amici del gruppo, a giro; con pochi amici arriva anche qualche passante. */
function useGuests() {
  const me = useCurrentUser()
  const members = useMaybeOpenGroup()?.members
  return useMemo(() => {
    const friends: Guest[] = (members ?? []).filter((m: PlayerDto) => m.id !== me.id)
    const known = new Set(friends.map((f) => `${f.avatar.shape}${f.avatar.color}`))
    const extra = STRANGERS.filter((s) => !known.has(`${s.avatar.shape}${s.avatar.color}`))
    const guests = [...friends, ...extra.slice(0, Math.max(0, ENOUGH - friends.length))]
    return (n: number) => guests[n % guests.length]!
  }, [members, me.id])
}

/** Si tocca un ingrediente alla volta; la giornata va avanti da sola. */
function Play({ current, error, onMove }: RoundPlayProps<GelatoData, GelatoMove>) {
  const data = current.view
  const startedAt = current.endsAt - current.limitMs
  const guestOf = useGuests()
  const sender = useRoundSender<GelatoMove>(onMove, current.endsAt, error)
  const [shop, setShop] = useState<Shop>(OPENING)
  const live = useRef(shop)
  const taps = useRef<Tap[]>([])
  /** Lo scatto dell'ultimo tocco. */
  const mark = useRef(0)

  /** Porta la gelateria fino ad adesso. */
  const advance = () => {
    const due = (Date.now() - startedAt) / TICK_MS
    let now = live.current
    if (now.over) return
    while (!now.over && now.tick + 1 <= due) now = step(data, now)
    if (now.lost > live.current.lost) play('gelato.lost')
    if (now.next > live.current.next) play('gelato.guest')
    live.current = now
    if (now.over) {
      play('game.over', { after: 500 })
      sender.sendAfter({ taps: taps.current }, END_PAUSE_MS)
    }
    setShop(now)
  }
  const advanceRef = useRef(advance)
  advanceRef.current = advance

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function tick() {
      advanceRef.current()
      if (!live.current.over) id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const touch = (ingredient: number) => {
    advance()
    const now = live.current
    // Con il banco vuoto un tocco non fa cadere niente: non c'è ancora nessuno da servire.
    if (!canTap(now) || !now.queue.length) return
    const next = tap(data, now, ingredient)
    if (!next) return
    taps.current = [...taps.current, [now.tick - mark.current, ingredient]]
    mark.current = now.tick
    sender.latest.current = { taps: taps.current }
    if (next.mistakes > now.mistakes) play('gelato.splat')
    else if (next.served > now.served) play('gelato.served')
    else play('gelato.scoop', { n: next.hand.length - 1 })
    live.current = next
    setShop(next)
  }

  // Per il primo gelato si accende la vaschetta giusta.
  const first = shop.served === 0 && shop.lost === 0 ? matching(data, shop)[0] : undefined
  const hint = first ? (data.customers[first.n]!.order[shop.hand.length] ?? null) : null
  return (
    <div className={css.play}>
      <NightFair
        fill
        sign={
          <>
            <span className={css.sign}>
              <span className={css.lives} role="img" aria-label={`Clienti che puoi ancora perdere: ${LIVES - shop.lost}`}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <Heart key={i} size={20} strokeWidth={2.6} className={i < LIVES - shop.lost ? css.life : css.gone} />
                ))}
              </span>
              <span>
                <b className={css.count}>{shop.score}</b> {shop.score === 1 ? 'punto' : 'punti'}
              </span>
            </span>
            <FormError message={error} />
          </>
        }
      >
        <Parlour data={data} shop={shop} guestOf={guestOf} onTap={touch} hint={hint} />
      </NightFair>
      {shop.over && <p className={css.over}>Si chiude!</p>}
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

const secondsText = (n: number) => `${n.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`

/** I numeri della giornata, uguali nel riepilogo e nel confronto. */
function statsOf(data: GelatoData, move: GelatoMove | null) {
  const end = replay(data, move ?? NO_MOVE) ?? OPENING
  const served = end.gone.filter((g) => g.points > 0)
  // Il gelato più alto consegnato; fra due uguali, il primo.
  let tallest: number[] = []
  for (const g of served) if (data.customers[g.n]!.order.length > tallest.length) tallest = data.customers[g.n]!.order
  return { end, tallest, lost: end.gone.filter((g) => g.points === 0), pace: end.served ? (end.tick * TICK_MS) / 1000 / end.served : null }
}
type Stats = ReturnType<typeof statsOf>

const ROWS: { label: string; value: (s: Stats) => string }[] = [
  { label: 'Gelati serviti', value: ({ end }) => String(end.served) },
  { label: 'Gusti giusti', value: ({ end }) => String(end.scoops) },
  { label: 'Un gelato ogni', value: ({ pace }) => (pace === null ? '–' : secondsText(pace)) },
  { label: 'Coni caduti', value: ({ end }) => String(end.mistakes) },
]

function Reveal({ done }: RoundRevealProps<GelatoData, GelatoMove>) {
  const guestOf = useGuests()
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>Gelateria chiusa!</p>
      <p>
        <span className={card.big}>{pointsText(stats.end.score)}</span>
      </p>
      <dl className={css.stats}>
        {ROWS.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value(stats)}</dd>
          </div>
        ))}
      </dl>
      {stats.lost.length > 0 && (
        <div className={css.lost}>
          <p className={card.soft}>Rimasti senza gelato</p>
          <ul>
            {stats.lost.map(({ n }) => (
              <li key={n}>
                <Cone order={done.view.customers[n]!.order} label={`Voleva ${orderText(done.view.customers[n]!.order)}`} />
                <Avatar avatar={guestOf(n).avatar} size={40} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

const gelatoRounds: RoundGame<GelatoData, GelatoMove> = {
  bare: true,
  stepLabel: () => 'Gelateria',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(gelatoRounds)

const Practice = makePractice<GelatoData, GelatoData, GelatoMove>(gelatoRounds, {
  generate: () => generateGelatoData(),
  view: (data) => data,
  limitsMs: () => [GELATO_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri clienti',
})

// ---------------------------------------------------------------- Lo schemino

const GUIDE_ORDER = [0, 3, 2]
function Guide() {
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        <li>
          <div className={css.guide}>
            <span className={css.wish}>
              <Cone order={GUIDE_ORDER} />
            </span>
            <Avatar avatar={STRANGERS[0]!.avatar} size={44} />
          </div>
          <span>Guarda cosa vuole</span>
        </li>
        <li>
          <div className={`${css.guide} ${css.tubs}`}>
            {(['fragola', 'pistacchio', 'limone'] as const).map((kind, i) => (
              <span key={kind}>
                <b>{i + 1}</b>
                <Tub kind={kind} />
              </span>
            ))}
            <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />
          </div>
          <span>Tocca dal basso in alto</span>
        </li>
        <li>
          <div className={`${css.guide} ${css.late}`}>
            <span className={css.wait}>
              <i />
            </span>
            <Avatar avatar={STRANGERS[1]!.avatar} size={56} />
          </div>
          <span>Servi prima che si stufi</span>
        </li>
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<GelatoMove>

function Comparison({ results }: { results: VisibleResults<GelatoData, GelatoMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="Il gelato più alto">
        <h3>Il gelato più alto</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <div className={css.tall}>
                  <Cone
                    order={mine.tallest}
                    room={5}
                    label={mine.tallest.length ? orderText(mine.tallest) : 'Nessun gelato servito: il cono è vuoto'}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <dl className={css.stats}>
                  {ROWS.map(({ label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value(mine)}</dd>
                    </div>
                  ))}
                </dl>
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => servedText(stats.get(entry.player.id)?.end.served ?? 0)}
      />
    </>
  )
}

export const gelatoClient: ClientGame<GelatoData, GelatoMove, GelatoData, GelatoMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: pointsText,
  moveName: { one: 'gelateria', many: 'gelaterie' },
  tiebreakNote: 'A parità di punti vince chi ha fatto cadere meno coni.',
}
