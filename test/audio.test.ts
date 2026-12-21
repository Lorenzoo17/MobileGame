import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordOf, chordsOf, midiOf, scoreOf, SONGS, stepSeconds, THEME, tokensOf, type Song } from '../src/audio/songs.ts'
import { GAME_IDS } from '../shared/games.ts'

const ALL: [string, Song][] = [['app', THEME], ...Object.entries(SONGS)]

test('ogni gioco ha la sua canzone, tutte diverse', () => {
  assert.deepEqual(Object.keys(SONGS).sort(), [...GAME_IDS].sort())
  const prints = ALL.map(([, song]) => JSON.stringify(song.parts))
  assert.equal(new Set(prints).size, prints.length)
})

test('gli spartiti tornano: ogni battuta ha i suoi passi', () => {
  for (const [name, song] of ALL) {
    const width = song.beats * song.steps
    for (const part of Object.values(song.parts)) {
      if (!part.tune) continue
      const bars = part.tune.split('|').map(tokensOf)
      assert.equal(bars.length, chordsOf(part).length, `${name}: battute e accordi`)
      bars.forEach((bar, i) => assert.equal(bar.length, width, `${name}: battuta ${i + 1}`))
      assert.notEqual(tokensOf(part.tune)[0], '-', name)
    }
    const patterns = [song.comp?.play, song.bass?.play, ...Object.values(song.drums ?? {})].filter((p) => p !== undefined)
    for (const pattern of patterns) assert.equal(pattern.length, width, `${name}: "${pattern}"`)
    if (song.comp) assert.match(song.comp.play, /^[x0-3.]+$/)
    if (song.bass) assert.match(song.bass.play, /^[1358.]+$/)
    for (const letter of song.form) assert.ok(song.parts[letter.toUpperCase()], `${name}: parte ${letter}`)
  }
})

test('la melodia va d’accordo con gli accordi all’inizio di ogni battuta', () => {
  for (const [name, song] of ALL) {
    for (const part of Object.values(song.parts)) {
      if (!part.tune) continue
      const chords = chordsOf(part)
      part.tune.split('|').forEach((bar, i) => {
        const first = tokensOf(bar)[0]!
        const { root, tones } = chordOf(chords[i]!)
        const allowed = tones.map((t) => (root + t) % 12)
        assert.ok(allowed.includes(midiOf(first) % 12), `${name}: ${first} su ${chords[i]}, battuta ${i + 1}`)
      })
    }
  }
})

test('le note si sentono dagli altoparlanti di un telefono e le canzoni non si ripetono subito', () => {
  for (const [name, song] of ALL) {
    const { length, notes, drums } = scoreOf(song)
    const seconds = length * stepSeconds(song)
    assert.ok(seconds >= 30 && seconds <= 90, `${name}: ${seconds.toFixed(0)} secondi`)
    for (const note of notes) {
      assert.ok(note.midi >= 40 && note.midi <= 96, `${name}: nota ${note.midi}`)
      assert.ok(note.step >= 0 && note.step < length && note.steps > 0 && note.level > 0 && note.level < 1, name)
    }
    for (const events of [notes, drums])
      assert.ok(
        events.every((e, i) => i === 0 || events[i - 1]!.step <= e.step),
        name,
      )
  }
})

test('i nomi delle note', () => {
  assert.equal(midiOf('A4'), 69)
  assert.equal(midiOf('C4'), 60)
  assert.equal(midiOf('Bb3'), 58)
  assert.throws(() => midiOf('H4'))
  assert.throws(() => chordOf('Cmaj9'))
})
