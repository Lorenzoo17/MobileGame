import { formatNumber } from '../lib/format.ts'
import styles from './Coin.module.css'

/** Il gettone della fiera: i punti di una sfida, una volta finita, diventano questi. */
export const Coin = ({ size = 24 }: { size?: number }) => (
  <svg className={styles.coin} viewBox="0 0 40 42" width={size} height={size * 1.05} aria-hidden="true">
    <ellipse cx="20" cy="23" rx="18" ry="18" fill="#8a4a12" />
    <circle cx="20" cy="19" r="18" fill="#f5a81c" stroke="#8a4a12" strokeWidth="1.6" />
    <circle cx="20" cy="19" r="13.4" fill="#ffc83a" stroke="#d98a10" strokeWidth="1.6" />
    <path
      d="M20 9.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"
      fill="#fff2b8"
      stroke="#d98a10"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M7 13.5a14.6 14.6 0 0 1 8-7.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
  </svg>
)

type Props = { value: number; size?: number; /** Con il segno: quelli guadagnati in una sfida. */ plus?: boolean; className?: string }

/** Il gettone con il suo numero: "3.162", o "+154" per una giornata. */
export const Coins = ({ value, size = 22, plus = false, className }: Props) => (
  <span className={className ? `${styles.coins} ${className}` : styles.coins}>
    <Coin size={size} />
    <span>
      {plus && '+'}
      {formatNumber(value)}
    </span>
    <span className="sr-only">{value === 1 ? ' gettone' : ' gettoni'}</span>
  </span>
)
