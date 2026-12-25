import { CanvasTexture, SRGBColorSpace } from 'three'

const INK = '#1d1445'
const made = new Map<string, CanvasTexture>()

/** Una targhetta con una scritta: disegnata una volta sola. */
export function labelOf(text: string, color: string, ink = INK) {
  const key = `${text} ${color}`
  const known = made.get(key)
  if (known) return known
  const canvas = document.createElement('canvas')
  const width = text.length > 3 ? 256 : 128
  canvas.width = width
  canvas.height = 80
  const pen = canvas.getContext('2d')!
  pen.fillStyle = INK
  pen.beginPath()
  pen.roundRect(0, 0, width, 80, 34)
  pen.fill()
  pen.fillStyle = color
  pen.beginPath()
  pen.roundRect(7, 7, width - 14, 66, 27)
  pen.fill()
  pen.fillStyle = ink
  pen.font = `900 52px ${getComputedStyle(document.body).fontFamily}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, width / 2, 43)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  made.set(key, texture)
  return texture
}
