import { useLoader } from '@react-three/fiber'
import { Mesh } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import boat from './models/boat.glb?url&no-inline'
import ferry from './models/ferry.glb?url&no-inline'
import { toonOf } from './Toon.tsx'

/** Si rifanno con Blender: un file .py per gioco in tools/models */
const FILES = { boat, ferry }
type Pack = keyof typeof FILES

/** Comincia a scaricare i modelli prima ancora che la scena si disegni. */
export const preload = (pack: Pack) => useLoader.preload(GLTFLoader, FILES[pack])

type ModelProps = { pack: Pack; name: string; /** Il colore delle parti che il modello lascia scegliere. */ tint?: string }

/** Un modello fatto in Blender, con la vernice da cartone animato. */
export function Model({ pack, name, tint }: ModelProps) {
  const found = useLoader(GLTFLoader, FILES[pack]).scene.getObjectByName(name)
  if (!(found instanceof Mesh)) return null
  // Le misure nel file sono numeri interi: la scala del nodo le riporta a quelle vere.
  return <mesh geometry={found.geometry} material={toonOf(tint)} scale={found.scale} dispose={null} />
}
