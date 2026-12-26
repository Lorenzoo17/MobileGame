/**
 * Toglie dai modelli i triangoli che sul telefono non si vedono: meno da scaricare e meno da disegnare.
 * Lo chiama kit.py alla fine di ogni file; a mano, dalla cartella del progetto:
 *
 *     node tools/models/slim.ts thief traffic
 *
 * Forma, luci e colori possono cambiare meno di un punto dello schermo, visti grandi come nel gioco. Un modello già
 * snellito non si tocca più: per rifarlo si riparte da Blender.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

const FOLDER = join(import.meta.dirname, '../../src/features/play/scene/models')
/**
 * Quanto può spostarsi la superficie, in parti della grandezza del modello: quelli dei giochi si vedono piccoli, quelli
 * delle anteprime uno alla volta e più grandi.
 */
const [IN_GAME, PREVIEW] = [0.006, 0.0025]
/** Nei giochi c'è anche un massimo, nelle misure della scena: così i modelli lunghi non perdono i pezzi piccoli. */
const MOST: Record<string, number> = {
  thief: 0.011,
  friends: 0.014,
  traffic: 0.012,
  roadside: 0.02,
  fishing: 0.006,
  ferry: 0.007,
  boat: 0.012,
  duck: 0.006,
  fair: 0.011,
}
const mostOf = (pack: string) => (pack.startsWith('mask-') ? MOST.friends : MOST[pack])
/** Quanto pesano normali e colori rispetto alla forma. */
const WEIGHTS = [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 1]

type Accessor = {
  bufferView: number
  componentType: number
  count: number
  type: string
  min?: number[]
  max?: number[]
  normalized?: boolean
}
type View = { buffer: number; byteOffset: number; byteLength: number; target: number; byteStride?: number }
type Gltf = {
  asset: { extras?: { slim: boolean } }
  accessors: Accessor[]
  bufferViews: View[]
  buffers: { byteLength: number }[]
  nodes: { name: string; scale: number[] }[]
  meshes: { name: string; primitives: [{ attributes: { POSITION: number; NORMAL: number; COLOR_0: number }; indices: number }] }[]
}

const padded = (data: Buffer, fill = 0) => Buffer.concat([data, Buffer.alloc(-data.length & 3, fill)])

function slim(pack: string) {
  const path = join(FOLDER, `${pack}.glb`)
  const file = readFileSync(path)
  const long = file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8', 20, 20 + long)) as Gltf
  if (doc.asset.extras?.slim) return console.log(`${pack}: già snellito`)
  const old = file.subarray(28 + long)
  const most = mostOf(pack)
  const [accessors, views, blobs]: [Accessor[], View[], Buffer[]] = [[], [], []]
  let size = 0
  const add = (data: Buffer, target: number, accessor: Omit<Accessor, 'bufferView'>, byteStride?: number) => {
    views.push({ buffer: 0, byteOffset: size, byteLength: data.length, target, ...(byteStride && { byteStride }) })
    blobs.push(padded(data))
    size += blobs.at(-1)!.length
    return accessors.push({ bufferView: views.length - 1, ...accessor }) - 1
  }

  let [before, after] = [0, 0]
  for (const [m, mesh] of doc.meshes.entries()) {
    const unit = doc.nodes[m]!.scale[0]!
    const [{ attributes, indices }] = mesh.primitives
    const bytesOf = (i: number) => old.subarray(doc.bufferViews[doc.accessors[i]!.bufferView]!.byteOffset)
    const [spots, normals, colors, faces] = [attributes.POSITION, attributes.NORMAL, attributes.COLOR_0, indices].map(bytesOf) as [
      Buffer,
      Buffer,
      Buffer,
      Buffer,
    ]
    const count = doc.accessors[attributes.POSITION]!.count
    const index = Uint32Array.from({ length: doc.accessors[indices]!.count }, (_, i) => faces.readUInt16LE(i * 2))
    const position = new Float32Array(count * 3)
    const extra = new Float32Array(count * 7)
    for (let v = 0; v < count; v++) {
      for (let k = 0; k < 3; k++) {
        position[v * 3 + k] = spots.readInt16LE(v * 8 + k * 2) * unit
        extra[v * 7 + k] = normals.readInt8(v * 4 + k) / 127
      }
      for (let k = 0; k < 4; k++) extra[v * 7 + 3 + k] = colors[v * 4 + k]! / 255
    }
    const span = (k: number) => Array.from({ length: count }, (_, v) => position[v * 3 + k]!)
    const large = Math.max(...[0, 1, 2].map((k) => Math.max(...span(k)) - Math.min(...span(k))))
    const error = most ? Math.min(most, IN_GAME * large) : PREVIEW * large
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, extra, 7, WEIGHTS, null, 0, error, ['ErrorAbsolute'])
    before += index.length / 3
    after += kept.length / 3

    // Restano solo i vertici ancora usati, nell'ordine in cui servono.
    const place = new Map<number, number>()
    for (const v of kept) if (!place.has(v)) place.set(v, place.size)
    const used = [...place.keys()]
    const pick = (data: Buffer, stride: number) => Buffer.concat(used.map((v) => data.subarray(v * stride, v * stride + stride)))
    const edge = (k: number) => used.map((v) => spots.readInt16LE(v * 8 + k * 2))
    const face = Buffer.alloc(kept.length * 2)
    kept.forEach((v, i) => face.writeUInt16LE(place.get(v)!, i * 2))
    attributes.POSITION = add(
      pick(spots, 8),
      34962,
      {
        componentType: 5122,
        count: used.length,
        type: 'VEC3',
        min: [0, 1, 2].map((k) => Math.min(...edge(k))),
        max: [0, 1, 2].map((k) => Math.max(...edge(k))),
      },
      8,
    )
    attributes.NORMAL = add(pick(normals, 4), 34962, { componentType: 5120, normalized: true, count: used.length, type: 'VEC3' }, 4)
    attributes.COLOR_0 = add(pick(colors, 4), 34962, { componentType: 5121, normalized: true, count: used.length, type: 'VEC4' }, 4)
    mesh.primitives[0].indices = add(face, 34963, { componentType: 5123, count: kept.length, type: 'SCALAR' })
  }

  const text = padded(
    Buffer.from(
      JSON.stringify({
        ...doc,
        asset: { ...doc.asset, extras: { slim: true } },
        accessors,
        bufferViews: views,
        buffers: [{ byteLength: size }],
      }),
    ),
    32,
  )
  const head = Buffer.from('glTF____________JSON')
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + text.length + size, 8)
  head.writeUInt32LE(text.length, 12)
  const body = Buffer.from('____BIN\0')
  body.writeUInt32LE(size, 0)
  writeFileSync(path, Buffer.concat([head, text, body, ...blobs]))
  console.log(
    `${pack}: da ${before} a ${after} triangoli, da ${Math.round(file.length / 1024)} a ${Math.round((28 + text.length + size) / 1024)} KB`,
  )
}

await MeshoptSimplifier.ready
process.argv.slice(2).forEach(slim)
