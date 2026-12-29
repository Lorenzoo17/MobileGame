import { useLoader } from '@react-three/fiber'
import { useLayoutEffect, useRef, type Ref } from 'react'
import { Euler, Matrix4, Mesh, Quaternion, Vector3, type InstancedMesh, type Plane } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import arrowspreview from './models/arrowspreview.glb?url&no-inline'
import boat from './models/boat.glb?url&no-inline'
import bomb from './models/bomb.glb?url&no-inline'
import bulbspreview from './models/bulbspreview.glb?url&no-inline'
import candythief from './models/candythief.glb?url&no-inline'
import canoe from './models/canoe.glb?url&no-inline'
import centerpreview from './models/centerpreview.glb?url&no-inline'
import chest from './models/chest.glb?url&no-inline'
import circlepreview from './models/circlepreview.glb?url&no-inline'
import conquest from './models/conquest.glb?url&no-inline'
import conquestpreview from './models/conquestpreview.glb?url&no-inline'
import cooppreview from './models/cooppreview.glb?url&no-inline'
import cups from './models/cups.glb?url&no-inline'
import drum from './models/drum.glb?url&no-inline'
import duck from './models/duck.glb?url&no-inline'
import eggspreview from './models/eggspreview.glb?url&no-inline'
import fair from './models/fair.glb?url&no-inline'
import ferry from './models/ferry.glb?url&no-inline'
import fishing from './models/fishing.glb?url&no-inline'
import flypreview from './models/flypreview.glb?url&no-inline'
import friends from './models/friends.glb?url&no-inline'
import frogpreview from './models/frogpreview.glb?url&no-inline'
import gelato from './models/gelato.glb?url&no-inline'
import granita from './models/granita.glb?url&no-inline'
import gravitypreview from './models/gravitypreview.glb?url&no-inline'
import hedgehog from './models/hedgehog.glb?url&no-inline'
import howmanypreview from './models/howmanypreview.glb?url&no-inline'
import icepreview from './models/icepreview.glb?url&no-inline'
import inflatepreview from './models/inflatepreview.glb?url&no-inline'
import inkpreview from './models/inkpreview.glb?url&no-inline'
import jam from './models/jam.glb?url&no-inline'
import knivespreview from './models/knivespreview.glb?url&no-inline'
import lights from './models/lights.glb?url&no-inline'
import loco from './models/loco.glb?url&no-inline'
import magnets from './models/magnets.glb?url&no-inline'
import marbles from './models/marbles.glb?url&no-inline'
import maskFantasma from './models/mask-fantasma.glb?url&no-inline'
import maskFiore from './models/mask-fiore.glb?url&no-inline'
import maskGoccia from './models/mask-goccia.glb?url&no-inline'
import maskQuadro from './models/mask-quadro.glb?url&no-inline'
import maskTondo from './models/mask-tondo.glb?url&no-inline'
import maskTrifoglio from './models/mask-trifoglio.glb?url&no-inline'
import mathspreview from './models/mathspreview.glb?url&no-inline'
import measurepreview from './models/measurepreview.glb?url&no-inline'
import oddpreview from './models/oddpreview.glb?url&no-inline'
import orderpreview from './models/orderpreview.glb?url&no-inline'
import panel from './models/panel.glb?url&no-inline'
import plush from './models/plush.glb?url&no-inline'
import popcorn from './models/popcorn.glb?url&no-inline'
import racket from './models/racket.glb?url&no-inline'
import reactpreview from './models/reactpreview.glb?url&no-inline'
import road from './models/road.glb?url&no-inline'
import roadside from './models/roadside.glb?url&no-inline'
import roller from './models/roller.glb?url&no-inline'
import ropepreview from './models/ropepreview.glb?url&no-inline'
import snakepreview from './models/snakepreview.glb?url&no-inline'
import sparkspreview from './models/sparkspreview.glb?url&no-inline'
import stackpreview from './models/stackpreview.glb?url&no-inline'
import stopwatchpreview from './models/stopwatchpreview.glb?url&no-inline'
import suitcase from './models/suitcase.glb?url&no-inline'
import swing from './models/swing.glb?url&no-inline'
import swingpreview from './models/swingpreview.glb?url&no-inline'
import thief from './models/thief.glb?url&no-inline'
import ticket from './models/ticket.glb?url&no-inline'
import tightrope from './models/tightrope.glb?url&no-inline'
import tightropepreview from './models/tightropepreview.glb?url&no-inline'
import traffic from './models/traffic.glb?url&no-inline'
import { toonOf } from './Toon.tsx'

/** Si rifanno con Blender: i file .py stanno in tools/models. */
const FILES = {
  arrowspreview,
  boat,
  bomb,
  bulbspreview,
  candythief,
  canoe,
  centerpreview,
  chest,
  circlepreview,
  conquest,
  conquestpreview,
  cooppreview,
  cups,
  drum,
  duck,
  eggspreview,
  fair,
  ferry,
  fishing,
  flypreview,
  friends,
  frogpreview,
  gelato,
  granita,
  gravitypreview,
  hedgehog,
  howmanypreview,
  icepreview,
  inflatepreview,
  inkpreview,
  jam,
  knivespreview,
  lights,
  loco,
  magnets,
  marbles,
  'mask-fantasma': maskFantasma,
  'mask-fiore': maskFiore,
  'mask-goccia': maskGoccia,
  'mask-quadro': maskQuadro,
  'mask-tondo': maskTondo,
  'mask-trifoglio': maskTrifoglio,
  mathspreview,
  measurepreview,
  oddpreview,
  orderpreview,
  panel,
  plush,
  popcorn,
  racket,
  reactpreview,
  road,
  roadside,
  roller,
  ropepreview,
  snakepreview,
  sparkspreview,
  stackpreview,
  stopwatchpreview,
  suitcase,
  swing,
  swingpreview,
  thief,
  ticket,
  tightrope,
  tightropepreview,
  traffic,
}
export type Pack = keyof typeof FILES

/** Comincia a scaricare i modelli prima ancora che la scena si disegni. */
export const preload = (...packs: Pack[]) => packs.forEach((pack) => useLoader.preload(GLTFLoader, FILES[pack]))

function useModel(pack: Pack, name: string) {
  const found = useLoader(GLTFLoader, FILES[pack]).scene.getObjectByName(name)
  if (!(found instanceof Mesh)) throw new Error(`Nel file ${pack}.glb manca il modello ${name}.`)
  return found
}

type ModelProps = {
  pack: Pack
  name: string
  /** Il colore delle parti che il modello lascia scegliere. */
  tint?: string
  /** Oltre questi piani il modello non si vede. */
  clip?: Plane[]
}

/** Un modello fatto in Blender, con la vernice da cartone animato. */
export function Model({ pack, name, tint, clip }: ModelProps) {
  const found = useModel(pack, name)
  // Le misure nel file sono numeri interi: la scala del nodo le riporta a quelle vere.
  return <mesh geometry={found.geometry} material={toonOf(tint, clip)} scale={found.scale} dispose={null} />
}

/** Dove sta una copia, di quanto è girata (in radianti) e quanto è grande. */
export type Spot = { x: number; z: number; y?: number; turn?: number; s?: number }

/** Tante copie ferme dello stesso modello, disegnate in un colpo solo: alberi, siepi, mattonelle. */
export function Models({ spots, ...model }: Omit<ModelProps, 'clip'> & { spots: readonly Spot[] }) {
  const { geometry, scale } = useModel(model.pack, model.name)
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    spots.forEach(({ x, z, y = 0, turn = 0, s = 1 }, i) =>
      ref.current!.setMatrixAt(
        i,
        new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), scale.clone().multiplyScalar(s)),
      ),
    )
    ref.current!.instanceMatrix.needsUpdate = true
  }, [spots, scale])
  if (!spots.length) return null
  return (
    <instancedMesh key={spots.length} ref={ref} args={[geometry, toonOf(model.tint), spots.length]} dispose={null} frustumCulled={false} />
  )
}

/**
 * Un posto per tante copie che vanno e vengono: ne tiene al massimo `room`, e sono sempre le stesse. Chi lo usa, a ogni
 * fotogramma, dice quante se ne vedono (`count`) e dove stanno; `userData.unit` riporta il modello alle misure vere.
 */
export function Pool({ pack, name, tint, room, ref }: Omit<ModelProps, 'clip'> & { room: number; ref: Ref<InstancedMesh> }) {
  const { geometry, scale } = useModel(pack, name)
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, toonOf(tint), room]}
      userData={{ unit: scale.x }}
      count={0}
      visible={false}
      dispose={null}
      frustumCulled={false}
    />
  )
}
