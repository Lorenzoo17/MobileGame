import { Volume2, VolumeX } from 'lucide-react'
import { play } from './engine.ts'
import { toggleMuted, useAudioSettings } from './settings.ts'

/** L'altoparlante in alto nelle partite: un tocco e tace tutto, un altro e si risente. */
export function SoundButton({ className }: { className?: string }) {
  const { music, effects, muted } = useAudioSettings()
  const silent = muted || (!music && !effects)
  const Icon = silent ? VolumeX : Volume2
  return (
    <button
      type="button"
      className={className}
      data-sound="none"
      aria-label="Audio"
      aria-pressed={!silent}
      onClick={() => {
        toggleMuted()
        play('ui.on')
      }}
    >
      <Icon size={24} strokeWidth={2.5} aria-hidden="true" />
    </button>
  )
}
