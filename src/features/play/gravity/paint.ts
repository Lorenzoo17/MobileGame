import {
  BODY,
  CARPET_THICK,
  carpetY,
  factorAt,
  HIGH,
  type Carpet,
  type GravityData,
  type Hit,
  type Spikes,
} from '../../../../shared/gravity.ts'

/*
 * La casa sottosopra, disegnata su una tela sola. Le misure sono in metri; sulla tela l'altezza va verso il basso, quindi
 * si passa da `Y`. Il pavimento e il soffitto sono uguali e ribaltati, mobili compresi: qui nessuno dei due è quello vero.
 * Le pareti e i bordi si disegnano una volta per misura dello schermo e poi si copiano, così ogni fotogramma costa poco.
 */

type Pen = CanvasRenderingContext2D
export const INK = '#1d1445'

export type Picture = {
  x: number
  y: number
  down: 1 | -1
  /** Se poggia i piedi. */
  stands: boolean
  /** Lo scatto, anche a metà: muove i tappeti. */
  tick: number
  /** I gettoni già presi. */
  taken: readonly number[]
  over: Hit | null
}
/** Cosa si vede: quanti metri in altezza, l'altezza di mezzo e quanti metri restano dietro a chi corre. */
export type View = { tall: number; middle: number; behind: number }

// ---------------------------------------------------------------- Le stanze

/** La parete a righe, i mobili in ombra e la cornice: cambiano di stanza in stanza. */
type Room = { wall: string; wall2: string; shade: string; glow: string }
const ROOMS: Room[] = [
  { wall: '#4a3aa0', wall2: '#5243ab', shade: '#3f3190', glow: '#ffe08a' },
  { wall: '#17707c', wall2: '#1c7b87', shade: '#12616c', glow: '#ffe9a6' },
  { wall: '#8c3a78', wall2: '#974483', shade: '#7b3069', glow: '#ffd38a' },
  { wall: '#2f4a94', wall2: '#37549f', shade: '#273e80', glow: '#fff0b0' },
]
/** La parete scorre più piano del corridoio; ogni stanza è larga così, in metri di parete. */
const [SLOWER, ROOM_LONG] = [0.62, 36]

const box = (c: Pen, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}
const disc = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
}

/** I mobili, in piedi con la base in (0, 0): in ombra, dello stesso colore della parete. */
const armchair = (c: Pen) => {
  box(c, -0.95, -2.3, 1.9, 1.8, 0.5)
  c.fill()
  box(c, -1.35, -1.35, 0.6, 1.1, 0.28)
  c.fill()
  box(c, 0.75, -1.35, 0.6, 1.1, 0.28)
  c.fill()
  c.fillRect(-1.1, -0.3, 0.22, 0.3)
  c.fillRect(0.88, -0.3, 0.22, 0.3)
}
const clock = (c: Pen, room: Room) => {
  box(c, -0.6, -3.9, 1.2, 3.9, 0.2)
  c.fill()
  c.beginPath()
  c.moveTo(-0.75, -3.8)
  c.lineTo(0, -4.6)
  c.lineTo(0.75, -3.8)
  c.fill()
  c.save()
  c.fillStyle = room.wall2
  disc(c, 0, -3.15, 0.42)
  c.fill()
  box(c, -0.28, -2.4, 0.56, 1.7, 0.14)
  c.fill()
  c.restore()
  c.lineWidth = 0.09
  c.strokeStyle = room.shade
  c.beginPath()
  c.moveTo(0, -3.4)
  c.lineTo(0, -3.15)
  c.lineTo(0.2, -3.05)
  c.moveTo(0, -2.4)
  c.lineTo(0.08, -1.3)
  c.stroke()
  disc(c, 0.09, -1.2, 0.15)
  c.fill()
}
const lamp = (c: Pen, room: Room) => {
  c.save()
  c.globalAlpha = 0.2
  c.fillStyle = room.glow
  disc(c, 0, -2.9, 1.5)
  c.fill()
  c.globalAlpha = 0.75
  c.beginPath()
  c.moveTo(-0.42, -3.35)
  c.lineTo(0.42, -3.35)
  c.lineTo(0.75, -2.45)
  c.lineTo(-0.75, -2.45)
  c.fill()
  c.restore()
  c.fillRect(-0.07, -2.45, 0.14, 2.4)
  box(c, -0.5, -0.16, 1, 0.16, 0.08)
  c.fill()
}
const plant = (c: Pen) => {
  c.beginPath()
  c.moveTo(-0.5, -0.9)
  c.lineTo(0.5, -0.9)
  c.lineTo(0.35, 0)
  c.lineTo(-0.35, 0)
  c.fill()
  for (const lean of [-0.9, -0.45, 0, 0.45, 0.9]) {
    c.beginPath()
    c.ellipse(lean * 0.75, -1.75 + Math.abs(lean) * 0.4, 0.22, 0.95, lean, 0, Math.PI * 2)
    c.fill()
  }
}
const FURNITURE = [armchair, clock, plant, lamp]

/** Una finestra con la luna, a mezz'aria. */
const moonlit = (c: Pen, x: number, room: Room) => {
  const y = HIGH / 2
  c.fillStyle = room.shade
  box(c, x - 1.35, y - 1.9, 2.7, 3.8, 1.35)
  c.fill()
  c.fillStyle = '#1f1758'
  box(c, x - 1.08, y - 1.63, 2.16, 3.26, 1.08)
  c.fill()
  c.save()
  c.clip()
  c.fillStyle = room.glow
  disc(c, x + 0.25, y - 0.55, 0.5)
  c.fill()
  c.fillStyle = '#1f1758'
  disc(c, x + 0.47, y - 0.68, 0.42)
  c.fill()
  c.fillStyle = '#ffffff'
  for (const [dx, dy] of [
    [-0.6, -0.9],
    [-0.35, 0.3],
    [0.6, 0.65],
    [-0.7, 1],
  ] as const) {
    disc(c, x + dx, y + dy, 0.055)
    c.fill()
  }
  c.restore()
  c.strokeStyle = room.shade
  c.lineWidth = 0.14
  c.beginPath()
  c.moveTo(x, y - 1.6)
  c.lineTo(x, y + 1.6)
  c.moveTo(x - 1, y + 0.2)
  c.lineTo(x + 1, y + 0.2)
  c.stroke()
}
/** Un quadro storto con un fantasmino. */
const portrait = (c: Pen, x: number, room: Room, lean: number) => {
  c.save()
  c.translate(x, HIGH / 2)
  c.rotate(lean)
  c.fillStyle = room.shade
  box(c, -1.15, -1.35, 2.3, 2.7, 0.2)
  c.fill()
  c.fillStyle = room.wall2
  box(c, -0.88, -1.08, 1.76, 2.16, 0.12)
  c.fill()
  c.fillStyle = room.shade
  c.beginPath()
  c.arc(0, -0.2, 0.5, Math.PI, 0)
  c.lineTo(0.5, 0.7)
  c.lineTo(0.25, 0.5)
  c.lineTo(0, 0.7)
  c.lineTo(-0.25, 0.5)
  c.lineTo(-0.5, 0.7)
  c.fill()
  c.fillStyle = room.wall2
  disc(c, -0.17, -0.2, 0.09)
  c.fill()
  disc(c, 0.17, -0.2, 0.09)
  c.fill()
  c.restore()
}
function drawRoom(c: Pen, room: Room, seed: number) {
  c.fillStyle = room.wall
  c.fillRect(0, 0, ROOM_LONG, HIGH)
  c.fillStyle = room.wall2
  for (let x = 0; x < ROOM_LONG; x += 1.5) c.fillRect(x, 0, 0.75, HIGH)
  for (let i = 0; i < 6; i++) {
    const x = 3 + i * 6
    if ((i + seed) % 2) portrait(c, x, room, i % 4 === 1 ? 0.12 : -0.09)
    else moonlit(c, x, room)
    // Gli stessi mobili, in piedi sul pavimento e a testa in giù sul soffitto.
    c.fillStyle = room.shade
    c.save()
    c.translate(x + 2.6, HIGH)
    FURNITURE[(i + seed) % 4]!(c, room)
    c.restore()
    c.fillStyle = room.shade
    c.save()
    c.translate(x + 0.4, 0)
    c.scale(1, -1)
    FURNITURE[(i * 3 + seed + 1) % 4]!(c, room)
    c.restore()
  }
  c.fillStyle = room.shade
  // Lo stipite fra una stanza e l'altra.
  c.fillRect(0, 0, 0.5, HIGH)
}

/** Il bordo del corridoio, largo FLOOR_LONG metri: le mattonelle, il battiscopa, e sotto le assi con le lampadine. */
const [FLOOR_LONG, FLOOR_DEEP] = [8, 9]
function drawFloor(c: Pen) {
  c.fillStyle = '#33246f'
  c.fillRect(0, 0, FLOOR_LONG, FLOOR_DEEP)
  for (let row = 0; row < 5; row++) {
    const y = 1.5 + row * 1.5
    c.fillStyle = row % 2 ? '#3a2a7c' : '#402f88'
    c.fillRect(0, y, FLOOR_LONG, 1.5)
    c.fillStyle = '#291c5e'
    c.fillRect(0, y, FLOOR_LONG, 0.09)
    for (let x = row % 2 ? 1 : 3; x < FLOOR_LONG; x += 4) {
      c.fillRect(x, y, 0.09, 1.5)
      // Sulle assi, un rombo o una stella intagliati.
      c.save()
      c.translate(x + 2, y + 0.79)
      c.fillStyle = row % 2 ? '#4c3a9a' : '#33256f'
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const [r, a] = [i % 2 ? (row % 2 ? 0.2 : 0.3) : 0.44, (i / 10) * Math.PI * 2 - Math.PI / 2]
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.fill()
      c.restore()
    }
  }
  for (let x = 0; x < FLOOR_LONG; x++) {
    c.fillStyle = x % 2 ? '#fff4e0' : '#ff8270'
    c.fillRect(x, 0, 1, 0.62)
  }
  c.fillStyle = 'rgb(29 20 69 / 16%)'
  c.fillRect(0, 0.42, FLOOR_LONG, 0.2)
  c.fillStyle = INK
  c.fillRect(0, -0.04, FLOOR_LONG, 0.1)
  c.fillRect(0, 0.62, FLOOR_LONG, 0.1)
  for (let x = 0.5; x < FLOOR_LONG; x += 1) {
    c.fillStyle = 'rgb(255 213 79 / 22%)'
    disc(c, x, 1.12, 0.36)
    c.fill()
    c.fillStyle = x % 2 < 1 ? '#ffd54f' : '#ffeeb0'
    disc(c, x, 1.12, 0.17)
    c.fill()
  }
}

/** Le strisce pronte, una serie per ogni misura (pixel per metro). */
type Strips = { rooms: HTMLCanvasElement[]; floor: HTMLCanvasElement }
const ready = new Map<number, Strips>()
function strip(long: number, tall: number, unit: number, draw: (c: Pen) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(long * unit)
  canvas.height = Math.ceil(tall * unit)
  const c = canvas.getContext('2d')!
  c.scale(canvas.width / long, canvas.height / tall)
  draw(c)
  return canvas
}
function stripsAt(unit: number) {
  const known = ready.get(unit)
  if (known) return known
  if (ready.size > 5) ready.delete(ready.keys().next().value!)
  // La parete sta dietro ed è tenue: basta metà della finezza, e pesa un quarto.
  const soft = Math.min(unit, 40)
  const made = {
    rooms: ROOMS.map((room, i) => strip(ROOM_LONG, HIGH, soft, (c) => drawRoom(c, room, i))),
    floor: strip(FLOOR_LONG, FLOOR_DEEP, unit, drawFloor),
  }
  ready.set(unit, made)
  return made
}

// ---------------------------------------------------------------- Le cose del corridoio

/** Le punte, con la base a 0 e verso l'alto (y negative). */
function thorns(c: Pen, from: number, to: number, base: number, high: number) {
  const count = Math.max(1, Math.round((to - from) / 0.62))
  const wide = (to - from) / count
  c.beginPath()
  c.moveTo(from, -base)
  for (let i = 0; i < count; i++) {
    c.lineTo(from + (i + 0.5) * wide, -base - high)
    c.lineTo(from + (i + 1) * wide, -base)
  }
  c.closePath()
  c.fillStyle = '#eef0ff'
  c.fill()
  c.stroke()
  // Un lato in ombra: sembrano di metallo.
  c.fillStyle = '#a9acd8'
  c.beginPath()
  for (let i = 0; i < count; i++) {
    c.moveTo(from + (i + 0.5) * wide, -base - high + 0.12)
    c.lineTo(from + (i + 0.92) * wide, -base - 0.02)
    c.lineTo(from + (i + 0.55) * wide, -base - 0.02)
  }
  c.fill()
}
function drawSpikes(c: Pen, [from, to, , high]: Spikes) {
  c.lineWidth = 0.09
  if (high < 1.5) {
    thorns(c, from, to, 0.16, high - 0.16)
    box(c, from - 0.08, -0.22, to - from + 0.16, 0.26, 0.08)
    c.fillStyle = '#ff5a4e'
    c.fill()
    c.stroke()
    return
  }
  // Una colonna: a strisce come un bastoncino di zucchero, con le punte in cima e ai lati.
  const top = high - 0.8
  const wide = to - from
  c.fillStyle = '#eef0ff'
  for (let y = 0.7; y < top - 0.3; y += 1.25)
    for (const s of [-1, 1]) {
      const edge = s < 0 ? from + 0.16 : to - 0.16
      c.beginPath()
      c.moveTo(edge, -y + 0.24)
      c.lineTo(edge + s * 0.34, -y)
      c.lineTo(edge, -y - 0.24)
      c.fill()
      c.stroke()
    }
  thorns(c, from + 0.05, to - 0.05, top - 0.05, 0.85)
  c.save()
  box(c, from + 0.14, -top, wide - 0.28, top + 0.1, 0.12)
  c.fillStyle = '#ff5a4e'
  c.fill()
  c.clip()
  c.fillStyle = '#fff4e0'
  for (let y = -0.4; y < top + 1; y += 1.25) {
    c.beginPath()
    c.moveTo(from, -y)
    c.lineTo(to, -y - 0.5)
    c.lineTo(to, -y - 1.05)
    c.lineTo(from, -y - 0.55)
    c.fill()
  }
  c.fillStyle = 'rgb(29 20 69 / 16%)'
  c.fillRect(to - 0.42, -top, 0.3, top + 0.1)
  c.restore()
  box(c, from + 0.14, -top, wide - 0.28, top + 0.1, 0.12)
  c.stroke()
}

function drawCarpet(c: Pen, [from, to]: Carpet, y: number, t: number) {
  const half = CARPET_THICK / 2
  const long = to - from
  c.lineWidth = 0.09
  // Le frange alle due estremità, che sventolano.
  c.strokeStyle = '#ffc531'
  c.lineWidth = 0.1
  c.beginPath()
  for (let i = 0; i < 4; i++) {
    const dy = -half + 0.08 + (i * (CARPET_THICK - 0.16)) / 3
    const wag = Math.sin(t * 9 + i) * 0.05
    c.moveTo(from + 0.05, y + dy)
    c.lineTo(from - 0.26, y + dy + wag)
    c.moveTo(to - 0.05, y + dy)
    c.lineTo(to + 0.2, y + dy - wag)
  }
  c.stroke()
  c.strokeStyle = INK
  c.lineWidth = 0.09
  box(c, from, y - half, long, CARPET_THICK, 0.16)
  c.fillStyle = '#19b795'
  c.fill()
  c.fillStyle = '#ffc531'
  c.fillRect(from + 0.12, y - half + 0.08, long - 0.24, 0.07)
  c.fillRect(from + 0.12, y + half - 0.15, long - 0.24, 0.07)
  const count = Math.max(1, Math.round((long - 0.5) / 0.8))
  for (let i = 0; i < count; i++) {
    const x = from + ((i + 0.5) * long) / count
    c.beginPath()
    c.moveTo(x - 0.2, y)
    c.lineTo(x, y - 0.12)
    c.lineTo(x + 0.2, y)
    c.lineTo(x, y + 0.12)
    c.fillStyle = i % 2 ? '#ff8270' : '#fff4e0'
    c.fill()
  }
  box(c, from, y - half, long, CARPET_THICK, 0.16)
  c.stroke()
}

/** Il portale: un anello alto quanto il corridoio. Le frecce dicono se si accelera o si rallenta. */
function drawPortal(c: Pen, x: number, factor: number, t: number, front: boolean) {
  const color = factor > 1 ? '#ff8a3d' : factor < 1 ? '#5ab8ff' : '#fff4e0'
  const [a, b] = front ? [-Math.PI / 2, Math.PI / 2] : [Math.PI / 2, Math.PI * 1.5]
  c.beginPath()
  c.ellipse(x, HIGH / 2, 0.85, HIGH / 2 - 0.05, 0, a, b)
  c.strokeStyle = INK
  c.lineWidth = 0.52
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = 0.32
  c.stroke()
  if (front) return
  c.beginPath()
  c.ellipse(x, HIGH / 2, 0.85, HIGH / 2 - 0.05, 0, 0, Math.PI * 2)
  c.globalAlpha = 0.35
  c.fillStyle = color
  c.fill()
  c.globalAlpha = 1
  if (factor === 1) return
  const way = factor > 1 ? 1 : -1
  c.strokeStyle = '#ffffff'
  c.lineWidth = 0.2
  c.lineJoin = 'round'
  c.beginPath()
  for (let i = 0; i < 5; i++) {
    const y = 1.6 + i * 2.2
    const push = ((t * 1.6 + i * 0.2) % 1) * 0.3 * way
    for (const dx of [-0.24, 0.14]) {
      c.moveTo(x + dx + push - 0.13 * way, y - 0.32)
      c.lineTo(x + dx + push + 0.13 * way, y)
      c.lineTo(x + dx + push - 0.13 * way, y + 0.32)
    }
  }
  c.stroke()
}

/** La stanza delle bolle: qui si galleggia. */
function drawBubbles(c: Pen, from: number, to: number, left: number, right: number, t: number) {
  const [a, b] = [Math.max(from, left - 1), Math.min(to, right + 1)]
  c.fillStyle = 'rgb(120 214 255 / 26%)'
  c.beginPath()
  const wobble = (y: number, s: number) => Math.sin(y * 1.4 + t * 2 * s) * 0.22
  c.moveTo(a, 0)
  if (a === from) for (let y = 0; y <= HIGH; y += 0.5) c.lineTo(from + wobble(y, 1), y)
  else c.lineTo(a, HIGH)
  if (b === to) for (let y = HIGH; y >= 0; y -= 0.5) c.lineTo(to + wobble(y, -1), y)
  else {
    c.lineTo(b, HIGH)
    c.lineTo(b, 0)
  }
  c.fill()
  c.strokeStyle = 'rgb(255 255 255 / 75%)'
  c.lineWidth = 0.07
  for (let i = Math.ceil(a / 1.3); i * 1.3 < b; i++) {
    const seed = Math.abs(Math.sin(i * 91.7) * 1000) % 1
    const r = 0.13 + seed * 0.3
    const y = HIGH - ((t * (0.8 + seed) + seed * 37) % (HIGH + 1))
    disc(c, i * 1.3 + Math.sin(t * 1.5 + i) * 0.2, y, r)
    c.stroke()
    c.beginPath()
    c.arc(i * 1.3 + Math.sin(t * 1.5 + i) * 0.2, y, r * 0.6, Math.PI * 1.1, Math.PI * 1.5)
    c.stroke()
  }
}

function drawCoin(c: Pen, x: number, y: number, t: number) {
  const turn = Math.cos(t * 3.4 + x)
  const w = 0.42 * Math.max(0.25, Math.abs(turn))
  c.beginPath()
  c.ellipse(x, y, w, 0.42, 0, 0, Math.PI * 2)
  c.fillStyle = '#ffc531'
  c.fill()
  c.strokeStyle = INK
  c.lineWidth = 0.09
  c.stroke()
  c.beginPath()
  c.ellipse(x, y, w * 0.58, 0.25, 0, 0, Math.PI * 2)
  c.strokeStyle = '#ef8f1c'
  c.lineWidth = 0.08
  c.stroke()
}

// ---------------------------------------------------------------- Il quadro intero

export type Trail = readonly (readonly [x: number, y: number])[]
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Disegna tutto tranne chi corre, che sta in uno strato suo; torna dove metterlo, in pixel dello schermo. */
export function paint(canvas: HTMLCanvasElement, data: GravityData, picture: Picture, view: View, color: string, trail: Trail = []) {
  const [wide, high] = [canvas.clientWidth, canvas.clientHeight]
  const c = canvas.getContext('2d', { alpha: false })
  if (!c || !wide || !high) return null
  const sharp = Math.min(2, window.devicePixelRatio || 1)
  const [pw, ph] = [Math.round(wide * sharp), Math.round(high * sharp)]
  if (canvas.width !== pw || canvas.height !== ph) [canvas.width, canvas.height] = [pw, ph]
  const unit = (high / view.tall) * sharp
  const left = picture.x - view.behind
  const span = pw / unit
  const right = left + span
  /** La cima della tela, contando i metri dal soffitto in giù. */
  const head = HIGH - view.middle - view.tall / 2
  const t = calm ? 0 : picture.tick / 60

  // La parete, stanza per stanza, copiata dalle strisce pronte.
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.imageSmoothingEnabled = true
  const { rooms, floor } = stripsAt(Math.round(unit))
  const wallLeft = left * SLOWER + 4
  for (let n = Math.floor(wallLeft / ROOM_LONG); n * ROOM_LONG < wallLeft + span; n++) {
    const room = rooms[((n % ROOMS.length) + ROOMS.length) % ROOMS.length]!
    c.drawImage(room, Math.floor((n * ROOM_LONG - wallLeft) * unit), -head * unit, Math.ceil(ROOM_LONG * unit) + 1, HIGH * unit)
  }

  c.setTransform(unit, 0, 0, unit, -left * unit, -head * unit)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const [a, b] of data.bubbles) if (b > left && a < right) drawBubbles(c, a, b, left, right, t)
  for (const [x, factor] of data.portals) if (x > left - 2 && x < right + 2) drawPortal(c, x, factor, t, false)

  // Andando più svelti del solito si vedono le scie d'aria.
  if (factorAt(data, picture.x) > 1 && !picture.over) {
    c.strokeStyle = 'rgb(255 255 255 / 45%)'
    c.lineWidth = 0.08
    c.beginPath()
    for (let i = 0; i < 7; i++) {
      const y = 0.9 + ((i * 5.3) % (HIGH - 1.8))
      const x = right - ((t * (17 + i * 2) + i * 3.7) % (span + 4))
      c.moveTo(x, y)
      c.lineTo(x + 1.8, y)
    }
    c.stroke()
  }

  c.strokeStyle = INK
  for (const it of data.spikes) {
    if (it[1] < left - 1 || it[0] > right + 1) continue
    c.save()
    c.translate(0, it[2] ? 0 : HIGH)
    if (it[2]) c.scale(1, -1)
    drawSpikes(c, it)
    c.restore()
  }
  for (const it of data.carpets) if (it[1] > left - 1 && it[0] < right + 1) drawCarpet(c, it, HIGH - carpetY(it, picture.tick), t)
  data.coins.forEach(([x, y], i) => {
    if (x > left - 1 && x < right + 1 && !picture.taken.includes(i)) drawCoin(c, x, HIGH - y, t)
  })

  // La scia di chi corre: si vede bene ogni capovolta.
  if (trail.length > 1) {
    c.fillStyle = color
    trail.forEach(([x, y], i) => {
      const k = (i + 1) / trail.length
      c.globalAlpha = k * 0.4
      disc(c, x, HIGH - y, 0.12 + k * 0.26)
      c.fill()
    })
    c.globalAlpha = 1
  }
  // Le gambe: corrono sul pavimento o sul soffitto, e in volo stanno raccolte.
  const feet = HIGH - picture.y + (picture.down * BODY.h) / 2
  const stride = picture.stands ? Math.sin(picture.x * 2.6) * 0.17 : 0.1
  c.strokeStyle = INK
  c.lineWidth = 0.12
  c.beginPath()
  for (const s of [-1, 1]) {
    c.moveTo(picture.x + s * 0.17, feet - picture.down * 0.25)
    c.lineTo(picture.x + s * (0.17 + stride) - (picture.stands ? 0 : 0.14), feet)
  }
  c.stroke()
  for (const [x, factor] of data.portals) if (x > left - 2 && x < right + 2) drawPortal(c, x, factor, t, true)

  // I due bordi: lo stesso disegno, uno ribaltato.
  c.setTransform(1, 0, 0, 1, 0, 0)
  const long = Math.round(FLOOR_LONG * unit)
  const bottom = Math.round((HIGH - head) * unit)
  const top = Math.round(-head * unit)
  const deep = Math.round(FLOOR_DEEP * unit)
  c.fillStyle = '#33246f'
  if (bottom + deep < ph) c.fillRect(0, bottom, pw, ph - bottom)
  if (top - deep > 0) c.fillRect(0, 0, pw, top)
  for (let at = -Math.round((((left % FLOOR_LONG) + FLOOR_LONG) % FLOOR_LONG) * unit); at < pw; at += long) {
    if (bottom < ph) c.drawImage(floor, at, bottom, long + 1, deep)
    if (top > 0) {
      c.setTransform(1, 0, 0, -1, 0, top)
      c.drawImage(floor, at, 0, long + 1, deep)
      c.setTransform(1, 0, 0, 1, 0, 0)
    }
  }
  return { left: ((picture.x - left) * unit) / sharp, top: ((HIGH - picture.y - head) * unit) / sharp, unit: unit / sharp }
}
