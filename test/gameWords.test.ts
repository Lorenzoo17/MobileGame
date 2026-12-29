import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GAME_IDS } from '../shared/games.ts'
import { totalMmOf } from '../shared/marbles.ts'
import { GAME_WORDS, scoreText } from '../src/features/play/games/words.ts'

test('ogni gioco sa dire il suo punteggio senza essere scaricato', () => {
  assert.deepEqual(Object.keys(GAME_WORDS).sort(), [...GAME_IDS].sort())
  // Un numero e la sua unità: staccata («12 metri»), oppure il segno di percentuale attaccato («97,52%»).
  for (const id of GAME_IDS) assert.match(scoreText(id, 1), /^[\d.,]+(%| \S)/)
  assert.equal(scoreText('canoa', 1), '1 metro')
  assert.equal(scoreText('canoa', 1234), '1234 metri')
  assert.equal(scoreText('canoa', 12, true), 'partita persa')
  assert.equal(scoreText('gioco-di-domani', 12), '12')
})

test('i centimetri delle biglie sono quelli del gioco', () => {
  assert.equal(scoreText('biglie', 5_000), `${(totalMmOf(5_000) / 10).toFixed(1).replace('.', ',')} cm`)
})
