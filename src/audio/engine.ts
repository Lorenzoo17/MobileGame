import type { GameId } from '../../shared/games.ts'
import { EFFECTS, type EffectName } from './effects.ts'
import { onAudioSettings, wantsEffects, wantsMusic } from './settings.ts'
import { scoreOf, SONGS, stepSeconds, THEME, type Song } from './songs.ts'
import { DRUMS, INSTRUMENTS, type Out } from './synth.ts'

/*
 * Il motore: accende l'audio al primo tocco (prima i telefoni non lo permettono), suona la canzone giusta
 * e i suoni brevi. Quando l'app non si vede tutto si ferma, e riprende da dov'era.
 */

const MUSIC_LEVEL = 0.5
const EFFECTS_LEVEL = 0.9
/** Quanto dura il passaggio da una canzone all'altra. */
const FADE = 0.7
/** Le note si preparano con questo anticipo: se il telefono ha un attimo di fatica la musica non zoppica. */
const AHEAD = 0.4
const PUMP_MS = 120
/** Lo stesso suono non parte due volte più vicino di così. */
const MIN_GAP = 0.03

type Sound = { ctx: AudioContext; music: GainNode; effects: GainNode }
let sound: Sound | null = null
/** Quando si è chiesto di accendere l'audio: i suoni di quel primo tocco si tengono, partono appena è pronto. */
let askedAt = -Infinity

type WithSession = Navigator & { audioSession?: { type: string } }

function open(): Sound | null {
  if (sound) return sound
  if (typeof AudioContext === 'undefined') return null
  // Su iPhone: non ferma la musica che si sta già ascoltando e rispetta il tasto del silenzioso.
  const session = (navigator as WithSession).audioSession
  if (session) session.type = 'ambient'
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  // Se tanti suoni capitano insieme, il volume non esplode.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.ratio.value = 8
  limiter.connect(ctx.destination)
  const bus = (level: number) => {
    const gain = ctx.createGain()
    gain.gain.value = level
    gain.connect(limiter)
    return gain
  }
  sound = { ctx, music: bus(MUSIC_LEVEL), effects: bus(EFFECTS_LEVEL) }
  return sound
}

function wake() {
  if (document.visibilityState === 'hidden' || !(wantsMusic() || wantsEffects())) return
  const ready = open()
  if (!ready) return
  if (ready.ctx.state !== 'running') {
    askedAt = performance.now()
    // Senza un tocco vero il browser dice di no: si riprova al prossimo.
    void ready.ctx.resume().catch(() => undefined)
  }
  tune()
}

// ---------------------------------------------------------------- La musica

type Player = { song: Song; stop: () => void }
let player: Player | null = null
/**
 * Le canzoni chieste dalle schermate: vale l'ultima. Se non ne chiede nessuna, c'è quella dell'app.
 * song: null = la musica la fa il gioco (askLive), e finché dura le canzoni tacciono.
 */
const asked: { song: Song | null }[] = []

function start({ ctx, music }: Sound, song: Song): Player {
  const gain = ctx.createGain()
  const now = ctx.currentTime
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(1, now + FADE)
  gain.connect(music)
  const out = { ctx, to: gain }
  const score = scoreOf(song)
  const step = stepSeconds(song)
  const begin = now + 0.15
  const from = { notes: 0, drums: 0 }

  /** Suona tutto quello che cade entro il prossimo tratto; finita la canzone, si riparte dall'inizio. */
  const pump = () => {
    const until = ctx.currentTime + AHEAD
    const go = <E extends { step: number }>(kind: 'notes' | 'drums', events: E[], play: (event: E, at: number) => void) => {
      if (!events.length) return
      for (;;) {
        const event = events[from[kind] % events.length]!
        const turn = Math.floor(from[kind] / events.length) * score.length
        const late = song.swing && event.step % song.steps ? song.swing : 0
        const at = begin + (turn + event.step + late) * step
        if (at > until) return
        from[kind]++
        // Se il telefono si era bloccato, le note ormai passate si saltano: non partono tutte insieme.
        if (at >= ctx.currentTime) play(event, at)
      }
    }
    go('notes', score.notes, (n, at) => INSTRUMENTS[n.with](out, { midi: n.midi, at, seconds: n.steps * step * 0.95, level: n.level }))
    go('drums', score.drums, (d, at) => DRUMS[d.drum](out, at, d.level))
  }
  pump()
  const timer = setInterval(pump, PUMP_MS)
  return {
    song,
    stop: () => {
      clearInterval(timer)
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4)
      setTimeout(() => gain.disconnect(), FADE * 1000 + AHEAD * 1000)
    },
  }
}

/** Mette la canzone che ci vuole adesso, se non sta già suonando. */
function tune() {
  const live = asked.some((request) => !request.song)
  const song = wantsMusic() && sound && !live ? (asked.at(-1)?.song ?? THEME) : null
  if (song === (player?.song ?? null)) return
  player?.stop()
  player = song && sound ? start(sound, song) : null
}

/** Una schermata chiede la musica del suo gioco; quando si chiude, la lascia. */
export function askSong(id: GameId) {
  const request = { song: SONGS[id] }
  asked.push(request)
  tune()
  return () => {
    asked.splice(asked.indexOf(request), 1)
    // Fra una schermata e l'altra passa un attimo: si aspetta, per non ripartire da capo con la stessa canzone.
    setTimeout(tune, 60)
  }
}

// ---------------------------------------------------------------- La musica a tempo con il gioco

/** Qualcosa da suonare in un momento preciso del gioco, in ms. */
export type Cue = { at: number; play: (out: Out, at: number) => void }

/** Quanto ci mette un suono a uscire davvero: con le cuffie senza fili anche due decimi di secondo. */
const delayOf = (ctx: AudioContext) => Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0)

/**
 * Suona dei pezzi di musica seguendo l'orologio del gioco (now, in ms), non quello dell'audio: così quello che si sente
 * e quello che si vede restano insieme, anche dopo una pausa. Restituisce come smettere.
 */
export function askLive(cues: readonly Cue[], now: () => number) {
  const request = { song: null }
  asked.push(request)
  tune()
  let next = 0
  let gain: GainNode | null = null
  const pump = () => {
    const ready = sound && wantsMusic() && sound.ctx.state === 'running' ? sound : null
    if (ready && !gain) {
      gain = ready.ctx.createGain()
      gain.connect(ready.music)
    }
    const t = now()
    while (next < cues.length && cues[next]!.at <= t + AHEAD * 1000) {
      const cue = cues[next++]!
      // Con l'audio spento le note passano lo stesso: riaccendendolo si riprende da dove è il gioco.
      if (!ready || !gain) continue
      const at = ready.ctx.currentTime + (cue.at - t) / 1000 - delayOf(ready.ctx)
      if (at >= ready.ctx.currentTime - 0.03) cue.play({ ctx: ready.ctx, to: gain }, Math.max(at, ready.ctx.currentTime))
    }
  }
  pump()
  const timer = setInterval(pump, PUMP_MS)
  return () => {
    clearInterval(timer)
    if (gain && sound) {
      const old = gain
      old.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.08)
      setTimeout(() => old.disconnect(), 1_000)
    }
    asked.splice(asked.indexOf(request), 1)
    setTimeout(tune, 60)
  }
}

/** Suona subito una nota che si può interrompere: finché si tiene premuto. Restituisce come fermarla. */
export function hold(make: (out: Out, at: number) => void) {
  if (!sound || !wantsEffects() || sound.ctx.state !== 'running') return () => undefined
  const { ctx, effects } = sound
  const gain = ctx.createGain()
  gain.connect(effects)
  make({ ctx, to: gain }, ctx.currentTime)
  setTimeout(() => gain.disconnect(), 6_000)
  return () => void gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
}

// ---------------------------------------------------------------- I suoni brevi

export type PlayOptions = {
  /** Di solito alza il tono: il numero della fermata, della pallina, del premio. */
  n?: number
  /** Da -1 (sinistra) a 1 (destra). */
  pan?: number
  /** Da 0 a 1. */
  level?: number
  /** Fra quanti ms. */
  after?: number
}

const lastAt = new Map<EffectName, number>()

export function play(name: EffectName, { n = 0, pan = 0, level = 1, after = 0 }: PlayOptions = {}) {
  if (!sound || !wantsEffects()) return
  const { ctx, effects } = sound
  if (ctx.state !== 'running' && performance.now() - askedAt > 800) return
  const at = ctx.currentTime + after / 1000
  if (Math.abs(at - (lastAt.get(name) ?? -Infinity)) < MIN_GAP) return
  lastAt.set(name, at)
  const gain = ctx.createGain()
  gain.gain.value = Math.max(0, Math.min(1, level))
  let tail: AudioNode = gain
  if (pan) {
    const side = ctx.createStereoPanner()
    side.pan.value = Math.max(-1, Math.min(1, pan))
    tail = gain.connect(side)
  }
  tail.connect(effects)
  EFFECTS[name]({ ctx, to: gain }, at, n)
  setTimeout(() => tail.disconnect(), after + 2_500)
}

// ---------------------------------------------------------------- Accensione

/** Il suono di un pulsante o di un link: lo dice l'attributo data-sound, se no è un tocco semplice. */
function clicked(event: Event) {
  const target = event.target instanceof Element ? event.target.closest('a, button, summary, [data-sound]') : null
  if (!target || target.closest('[data-sound="none"]')) return
  const kind = target.closest<HTMLElement>('[data-sound]')?.dataset.sound
  play(kind === 'primary' || kind === 'back' || kind === 'tab' ? `ui.${kind}` : 'ui.tap')
}

/** Interruttori e menu a scelta. */
function changed(event: Event) {
  const { target } = event
  if (target instanceof HTMLInputElement && target.type === 'checkbox') play(target.checked ? 'ui.on' : 'ui.off')
  else if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === 'radio')) play('ui.tab')
}

/** Da chiamare una volta sola, all'avvio dell'app. */
export function startAudio() {
  // Quale di questi eventi vale come "primo tocco" cambia da un browser all'altro.
  for (const name of ['pointerup', 'touchend', 'keydown', 'click']) window.addEventListener(name, wake, { capture: true, passive: true })
  // In cattura: dopo il clic il pulsante potrebbe non esserci già più.
  document.addEventListener('click', clicked, true)
  document.addEventListener('change', changed)
  document.addEventListener('visibilitychange', () => {
    if (!sound) return
    if (document.visibilityState === 'hidden') void sound.ctx.suspend().catch(() => undefined)
    else wake()
  })
  onAudioSettings(() => {
    wake()
    tune()
    // Tutto spento: l'audio si ferma del tutto e non consuma batteria.
    setTimeout(() => {
      if (sound && !wantsMusic() && !wantsEffects()) void sound.ctx.suspend().catch(() => undefined)
    }, 1_000)
  })
}
