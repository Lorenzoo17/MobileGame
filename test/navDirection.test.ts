import assert from 'node:assert/strict'
import { test } from 'node:test'
import { navDirection } from '../src/lib/navDirection.ts'

test('le schermate entrano dalla parte giusta', () => {
  const g = '/gruppi/abc'
  const cases = [
    ['/', g, 'forward'],
    [g, '/', 'back'],
    [g, `${g}/classifica`, 'next'],
    [`${g}/amici`, `${g}/classifica`, 'prev'],
    [`${g}/amici`, g, 'prev'],
    [g, `${g}/profilo`, 'forward'],
    [`${g}/profilo`, `${g}/impostazioni`, 'forward'],
    [`${g}/impostazioni`, `${g}/profilo`, 'back'],
    [`${g}/amici`, `${g}/amici/luca`, 'forward'],
    [`${g}/amici/luca`, `${g}/amici`, 'back'],
    [g, `${g}/sfide/2026-12-30/gioca`, 'forward'],
    [`${g}/sfide/2026-12-30/gioca`, `${g}/sfide/2026-12-30`, 'forward'],
    [`${g}/sfide/2026-12-30/gioca`, g, 'back'],
    ['/', '/gruppi/nuovo', 'forward'],
    ['/', '/invito', 'forward'],
    ['/impostazioni', '/', 'back'],
    ['/gruppi/abc', '/gruppi/def', 'fade'],
  ]
  for (const [from, to, way] of cases) assert.equal(navDirection(from!, to!), way, `${from} → ${to}`)
})
