import styles from './Lights.module.css'

const BULBS = [
  [24, 20], [67, 26], [110, 26], [152, 20], [193, 14], [233, 12], [273, 12], [313, 13],
]

/** Il filo di lampadine della fiera. */
export const Lights = () => (
  <svg className={styles.lights} viewBox="0 0 335 36" aria-hidden="true">
    <path className={styles.wire} d="M0 10Q84 36 168 14T335 10" />
    {BULBS.map(([cx, cy]) => (
      <circle key={cx} cx={cx} cy={cy} r="4.5" />
    ))}
  </svg>
)
