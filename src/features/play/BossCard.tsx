import styles from './BossCard.module.css'

const Monster = () => (
  <svg className={styles.monster} viewBox="0 0 100 100" aria-hidden="true">
    <g stroke="#1d1445" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <path d="M22 46C8 42 5 30 9 20c7 9 14 11 23 13zM78 46c14-4 17-16 13-26-7 9-14 11-23 13z" fill="#ffa53b" />
      <path
        d="M50 27c18 0 31 12 32 28 7 4 9 11 4 16 1 8-6 13-14 11-5 7-15 7-21 3-7 5-17 4-21-3-9 2-15-4-14-11-5-6-3-13 3-16 1-16 14-28 31-28z"
        fill="#9a72ff"
      />
      <path d="M31 29 27 9l13 9L50 5l10 13 13-9-4 20c-12-5-26-5-38 0z" fill="#ffd43b" />
      <path d="M30 47l14 6M70 47l-14 6" fill="none" />
    </g>
    <circle cx="50" cy="19" r="3.5" fill="#ff5f7e" />
    <g fill="#1d1445">
      <ellipse cx="39" cy="57" rx="4" ry="5" />
      <ellipse cx="61" cy="57" rx="4" ry="5" />
      <path d="M36 67q14 9 28 0-3 13-14 13T36 67z" />
    </g>
    <path d="M41 69l3 6 3-4.5zM59 69l-3 6-3-4.5z" fill="#fff" />
    <g fill="#ff9fc9" opacity="0.8">
      <ellipse cx="28" cy="65" rx="5" ry="3" />
      <ellipse cx="72" cy="65" rx="5" ry="3" />
    </g>
  </svg>
)

/** La settimana del boss: per ora solo l'annuncio, la sfida arriverà più avanti. */
export const BossCard = () => (
  <section className={styles.card} aria-labelledby="boss">
    <Monster />
    <div>
      <h2 id="boss">Settimana del boss</h2>
      <p>Un nemico da battere tutti insieme.</p>
    </div>
    <span className={styles.soon}>In arrivo</span>
  </section>
)
