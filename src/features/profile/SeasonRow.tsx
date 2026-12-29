import type { GroupDto } from '../../../shared/api.ts'
import { useGroups, useLeaderboard } from '../../api/hooks.ts'
import { LinkRow, Rows, Swatch } from '../../components/Rows.tsx'
import { formatNumber } from '../../lib/format.ts'
import { seriesOf } from '../leaderboard/trend.ts'
import styles from './ProfilePage.module.css'

const textOf = (position: number | null | undefined, points: number) =>
  position ? `${position}° posto · ${formatNumber(points)} ${points === 1 ? 'gettone' : 'gettoni'}` : 'Ancora nessuna partita'

const [WIDTH, HEIGHT] = [76, 26]

/** I gettoni del mese in piccolo: solo la forma della salita, i numeri stanno accanto. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const top = Math.max(1, ...values)
  const points = values.map((v, i) => `${2 + (i * (WIDTH - 4)) / (values.length - 1)},${HEIGHT - 2 - (v / top) * (HEIGHT - 4)}`)
  return (
    <svg className={styles.spark} width={WIDTH} height={HEIGHT} aria-hidden="true">
      <polyline points={points.join(' ')} />
    </svg>
  )
}

/** Come sta andando questo mese in un gruppo: posto, gettoni e la salita giorno per giorno. */
export function SeasonRow({ group, playerId, title }: { group: GroupDto; playerId: string; title: string }) {
  const { data: board } = useLeaderboard(group.id, 'current')
  const standing = board?.standings.find((s) => s.player.id === playerId)
  const played = standing && standing.daysPlayed > 0
  return (
    <Rows>
      <LinkRow
        to={`/gruppi/${group.id}/classifica`}
        label={title}
        detail={board ? textOf(played ? standing.position : null, standing?.points ?? 0) : '…'}
      >
        {played && <Sparkline values={seriesOf(board!.trend, [playerId], 'gettoni')[0]!.values} />}
      </LinkRow>
    </Rows>
  )
}

/** Fuori dai gruppi: la stagione di ognuno. */
export function MySeasons() {
  const { data: groups } = useGroups()
  if (!groups?.length) return null
  return (
    <section className={styles.section} aria-labelledby="stagione">
      <h2 id="stagione">La mia stagione</h2>
      <Rows plain>
        {groups.map((group) => (
          <LinkRow
            key={group.id}
            to={`/gruppi/${group.id}/classifica`}
            icon={<Swatch color={group.color} />}
            label={group.name}
            detail={textOf(group.position, group.points)}
          />
        ))}
      </Rows>
    </section>
  )
}
