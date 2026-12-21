import { chooseAudio, useAudioSettings } from '../../audio/settings.ts'
import styles from './Notifications.module.css'

/** Musica e suoni, ognuno con il suo interruttore. Vale solo per questo telefono. */
export function Sounds() {
  const { music, effects, muted } = useAudioSettings()
  return (
    <section className={styles.section} aria-labelledby="audio">
      <h2 id="audio">Audio</h2>
      <label className={styles.check}>
        <input type="checkbox" checked={music && !muted} onChange={(e) => chooseAudio('music', e.target.checked)} />
        Musica
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={effects && !muted} onChange={(e) => chooseAudio('effects', e.target.checked)} />
        Suoni
      </label>
    </section>
  )
}
