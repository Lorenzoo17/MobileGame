import type { PlayerDto } from '../../shared/api.ts'
import { Avatar } from './Avatar.tsx'
import styles from './AvatarPile.module.css'

type Props = { players: PlayerDto[]; size?: number }

export function AvatarPile({ players, size = 40 }: Props) {
  return (
    <ul className={styles.pile}>
      {players.map((p) => (
        <li key={p.id}>
          <Avatar avatar={p.avatar} size={size} label={p.name} />
        </li>
      ))}
    </ul>
  )
}
