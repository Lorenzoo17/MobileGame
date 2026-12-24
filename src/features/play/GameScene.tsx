import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import { CatmullRomCurve3, Shape, Vector3, type Group } from 'three'
import type { GameId } from '../../../shared/games.ts'
import { Magnet, MODELS } from './fishing/prizes.tsx'
import { Model } from './scene/models.tsx'
import { Paint } from './scene/Paint.tsx'
import { Sea } from './scene/Water.tsx'

const DuckPrize = MODELS.papera

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const yawAt = (t: number) => -0.6 + Math.sin(t * 0.8) * 0.7

/** Galleggia e si gira per farsi vedere da più lati; fermo per chi preferisce meno animazioni. */
function Floating({ children, sway = 0.12 }: { children: ReactNode; sway?: number }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = clock.elapsedTime
    ref.current.position.y = Math.sin(t * 2) * sway
    ref.current.rotation.set(0, yawAt(t), Math.sin(t * 2 + 0.8) * 0.09)
  })
  return (
    <group ref={ref} rotation={[0, -0.6, 0]}>
      {children}
    </group>
  )
}

const Ferry = () => (
  <>
    <Floating sway={0.05}>
      <Model pack="boat" name="boat" tint="#ff5a5f" />
    </Floating>
    <Sea radius={2.1} level={-0.1} yawAt={yawAt} />
  </>
)

/** Una torta alla fragola sul suo piatto, vista un po' dall'alto. */
const Cake = () => (
  <Floating>
    <group rotation={[0.45, 0, 0]}>
      <mesh position={[0, -0.55, 0]}>
        <cylinderGeometry args={[1.95, 1.95, 0.12, 40]} />
        <Paint color="#ffffff" />
      </mesh>
      <mesh position={[0, -0.15, 0]}>
        <cylinderGeometry args={[1.5, 1.5, 0.7, 40]} />
        <Paint color="#f2bd6d" />
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[1.42, 1.5, 0.14, 40]} />
        <Paint color="#ffb3d4" />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 5) * 0.95, 0.42, Math.sin((i * 2 * Math.PI) / 5) * 0.95]}>
          <sphereGeometry args={[0.2, 10, 8]} />
          <Paint color="#e5484d" />
        </mesh>
      ))}
      <mesh position={[0, 0.48, 0]} rotation={[0, 0.4, 0]}>
        <octahedronGeometry args={[0.32]} />
        <Paint color="#ffd43b" />
      </mesh>
    </group>
  </Floating>
)

/** I colori delle facce sull'insegna, come nel gioco. */
const FACE_COLORS = ['#ffd43b', '#ff8270', '#ffa6d5', '#74ccff', '#c6ee52', '#ffa63d']
const LIT = 1

/** Il tendone di notte: tetto a spicchi, l'insegna con sei facce e una sola accesa. */
const Lights = () => (
  <Floating>
    <group position={[0, -0.25, 0]}>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[0, 1.3, 0]}>
          <coneGeometry args={[1.75, 0.9, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4]} />
          <Paint color={i % 2 ? '#ffffff' : '#e5484d'} />
        </mesh>
      ))}
      <mesh position={[0, 1.95, 0]}>
        <sphereGeometry args={[0.12, 10, 8]} />
        <Paint color="#ffd43b" />
      </mesh>
      <mesh>
        <boxGeometry args={[2.7, 1.7, 1.5]} />
        <Paint color="#2b1f66" />
      </mesh>
      {FACE_COLORS.map((color, i) => (
        <mesh key={color} position={[(i % 3) * 0.82 - 0.82, i < 3 ? 0.36 : -0.38, 0.76]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.1, 24]} />
          <meshStandardMaterial
            color={color}
            flatShading
            emissive={i === LIT ? color : '#000000'}
            emissiveIntensity={i === LIT ? 0.9 : 0}
            transparent
            opacity={i === LIT ? 1 : 0.55}
          />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[i * 0.42 - 1.26, 0.9, 0.76]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color="#fff4b0" emissive="#ffd43b" emissiveIntensity={0.8} />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** I peluche a cuscino impilati sul piedistallo verde, un po' storti, con l'ultimo (un gattino) appeso alla gru. */
const TOWER = [
  { x: 0, w: 1.7, color: '#74ccff', shade: '#5fa0d2' },
  { x: 0.16, w: 1.45, color: '#ffa6d5', shade: '#c983b2' },
  { x: 0.02, w: 1.25, color: '#7fe0c2', shade: '#67afa4' },
  { x: 0.2, w: 1.1, color: '#c6ee52', shade: '#9dba4f' },
]
/** Un peluche: il cuscino, il fianco più scuro sotto e due occhietti. */
function Plush({ w, color, shade, h = 0.42 }: { w: number; color: string; shade: string; h?: number }) {
  return (
    <>
      <mesh position={[0, -h * 0.38, 0]}>
        <boxGeometry args={[w + 0.02, h * 0.24, 0.72]} />
        <Paint color={shade} />
      </mesh>
      <mesh>
        <boxGeometry args={[w, h, 0.7]} />
        <Paint color={color} />
      </mesh>
      {[-0.12, 0.12].map((e) => (
        <mesh key={e} position={[e, 0.02, 0.36]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <Paint color="#1d1445" />
        </mesh>
      ))}
    </>
  )
}
const Tower = () => (
  <Floating>
    <group position={[0, -1.2, 0]}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[2, 0.3, 1]} />
        <Paint color="#2a7f78" />
      </mesh>
      {TOWER.map(({ x, w, color, shade }, i) => (
        <group key={color} position={[x, 0.37 + i * 0.44, 0]}>
          <Plush w={w} color={color} shade={shade} />
        </group>
      ))}
      <group position={[-0.35, 2.75, 0]}>
        <Plush w={1} color="#ffd43b" shade="#c9a63d" />
        {[-0.34, 0.34].map((x) => (
          <mesh key={x} position={[x, 0.34, 0]}>
            <coneGeometry args={[0.17, 0.3, 4]} />
            <Paint color="#ffd43b" />
          </mesh>
        ))}
        <mesh position={[0, 0.75, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 1.1, 6]} />
          <Paint color="#1d1445" />
        </mesh>
        <mesh position={[0, -0.24, 0]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <Paint color="#ffd43b" />
        </mesh>
      </group>
    </group>
  </Floating>
)

/** Tre cilindri rossi sul tavolo di legno; quello di mezzo è alzato e sotto brilla la stella. */
const Cups = () => (
  <Floating>
    <group position={[0, -0.6, 0]}>
      <mesh position={[0, -0.25, 0]}>
        <boxGeometry args={[3.6, 0.2, 1.6]} />
        <Paint color="#c98a4b" />
      </mesh>
      {[-1.15, 0, 1.15].map((x) => (
        <group key={x} position={[x, x === 0 ? 1.1 : 0.45, 0]}>
          <mesh>
            <cylinderGeometry args={[0.38, 0.46, 1.1, 24]} />
            <Paint color="#e5484d" />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.43, 0.44, 0.18, 24]} />
            <Paint color="#ffd43b" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.05, 0]} rotation={[0, 0, 0]}>
        <octahedronGeometry args={[0.26]} />
        <Paint color="#ffd43b" />
      </mesh>
    </group>
  </Floating>
)

/** La valigia aperta con i premi a blocchetti incastrati dentro. */
const SUITCASE_BLOCKS: [number, number, string][] = [
  [-0.9, -0.45, '#ff8270'],
  [-0.45, -0.45, '#ff8270'],
  [-0.9, 0, '#ff8270'],
  [0, -0.45, '#74ccff'],
  [0.45, -0.45, '#74ccff'],
  [0.9, -0.45, '#74ccff'],
  [-0.45, 0, '#ffd43b'],
  [0, 0, '#ffd43b'],
  [-0.45, 0.45, '#ffd43b'],
  [0.45, 0, '#7bd389'],
  [0.9, 0, '#7bd389'],
  [0.45, 0.45, '#7bd389'],
  [0.9, 0.45, '#7bd389'],
]
const Suitcase = () => (
  <Floating>
    <group rotation={[0.9, 0, 0]} position={[0, -0.1, 0]}>
      <mesh>
        <boxGeometry args={[2.6, 0.35, 1.8]} />
        <Paint color="#a86b3c" />
      </mesh>
      <mesh position={[0, 0.18, 0]}>
        <boxGeometry args={[2.3, 0.02, 1.5]} />
        <Paint color="#3a2a5c" />
      </mesh>
      <mesh position={[0, 0.9, -1.05]} rotation={[-0.35, 0, 0]}>
        <boxGeometry args={[2.6, 1.8, 0.2]} />
        <Paint color="#8a552e" />
      </mesh>
      {SUITCASE_BLOCKS.map(([x, z, color]) => (
        <mesh key={`${x}${z}`} position={[x, 0.33, z]}>
          <boxGeometry args={[0.42, 0.28, 0.42]} />
          <Paint color={color} />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** Il blocco che rotola sulla pedana 3 × 3: le caselle già toccate sono colorate. */
const ROLLER_PAINTED = new Set(['0,0', '1,0', '2,0', '2,1', '1,1'])
function RollingBlock() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    // Mezzo giro avanti e indietro sullo spigolo: si vede che rotola, senza uscire dalla pedana.
    ref.current.rotation.z = -Math.max(0, Math.sin(clock.elapsedTime * 1.6)) * 0.5
  })
  return (
    <group position={[0.3, 0, 0.6]}>
      <group ref={ref}>
        <mesh position={[-0.3, 0.6, 0]}>
          <boxGeometry args={[0.58, 1.18, 0.58]} />
          <Paint color="#ff8270" />
        </mesh>
        {[-0.42, -0.18].map((x) => (
          <mesh key={x} position={[x, 0.85, 0.3]}>
            <sphereGeometry args={[0.055, 12, 8]} />
            <Paint color="#1d1445" />
          </mesh>
        ))}
      </group>
    </group>
  )
}
const Roller = () => (
  <Floating>
    <group rotation={[0.45, 0.6, 0]} position={[0, -0.5, 0]}>
      {[0, 1, 2].flatMap((x) =>
        [0, 1, 2].map((z) => (
          <mesh key={`${x}${z}`} position={[(x - 1) * 0.62, -0.1, (z - 1) * 0.62]}>
            <boxGeometry args={[0.58, 0.2, 0.58]} />
            <Paint color={ROLLER_PAINTED.has(`${x},${z}`) ? '#ffa6d5' : '#f3efe6'} />
          </mesh>
        )),
      )}
      <RollingBlock />
    </group>
  </Floating>
)

/** Il trenino con un vagone, i binari di caselle, la bandiera e un gettone che gira. */
const TRAIN_TILES = [-1.5, -0.75, 0, 0.75, 1.5]
function SpinningCoin() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = clock.elapsedTime * 2
  })
  return (
    <group ref={ref} position={[0.15, 1.75, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.09, 24]} />
        <Paint color="#ffd43b" />
      </mesh>
    </group>
  )
}
/** Un pezzo del trenino: la cassa e le quattro ruote. */
const TrainCar = ({ x, h, color }: { x: number; h: number; color: string }) => (
  <group position={[x, 0, 0]}>
    <mesh position={[0, 0.2 + h / 2, 0]}>
      <boxGeometry args={[0.85, h, 0.72]} />
      <Paint color={color} />
    </mesh>
    {[-0.25, 0.25].flatMap((wx) =>
      [-0.37, 0.37].map((z) => (
        <mesh key={`${wx}${z}`} position={[wx, 0.16, z]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.08, 16]} />
          <Paint color="#2c1f6b" />
        </mesh>
      )),
    )}
  </group>
)
const Train = () => (
  <Floating>
    <group rotation={[0.3, 0, 0]} position={[0, -0.7, 0]}>
      {TRAIN_TILES.map((x, i) => (
        <mesh key={x} position={[x, -0.12, 0]}>
          <boxGeometry args={[0.7, 0.24, 1]} />
          <Paint color={i === 4 ? '#ffd43b' : i % 2 ? '#f3e4c4' : '#fbf1dc'} />
        </mesh>
      ))}
      <TrainCar x={-1.1} h={0.45} color="#74ccff" />
      <TrainCar x={-0.1} h={0.85} color="#ff8270" />
      <mesh position={[0.12, 1.2, 0]}>
        <cylinderGeometry args={[0.13, 0.1, 0.34, 12]} />
        <Paint color="#4a3d8f" />
      </mesh>
      {[-0.22, 0.02].map((x) => (
        <mesh key={x} position={[x, 0.72, 0.37]}>
          <sphereGeometry args={[0.065, 12, 8]} />
          <Paint color="#1d1445" />
        </mesh>
      ))}
      <mesh position={[1.5, 0.75, -0.3]}>
        <cylinderGeometry args={[0.04, 0.04, 1.5, 8]} />
        <Paint color="#1d1445" />
      </mesh>
      <mesh position={[1.26, 1.25, -0.3]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.15]}>
        <coneGeometry args={[0.26, 0.5, 4]} />
        <Paint color="#e5484d" />
      </mesh>
      <SpinningCoin />
    </group>
  </Floating>
)

/** Il campo da tennis con la rete: la pallina va e viene facendo un arco, con la sua ombra. */
function BouncingBall() {
  const ball = useRef<Group>(null)
  const shade = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ball.current || !shade.current || reducedMotion) return
    const x = Math.sin(clock.elapsedTime * 2.2)
    ball.current.position.set(x * 1.05, 0.55 + (1 - x * x) * 0.85, 0)
    shade.current.position.x = x * 1.05
  })
  return (
    <>
      <group ref={ball} position={[0.4, 1.2, 0]}>
        <mesh>
          <sphereGeometry args={[0.22, 18, 14]} />
          <Paint color="#ffd43b" />
        </mesh>
      </group>
      <group ref={shade} position={[0.4, 0.02, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.2, 20]} />
          <meshBasicMaterial color="#1d1445" transparent opacity={0.35} />
        </mesh>
      </group>
    </>
  )
}
const Tennis = () => (
  <Floating>
    <group rotation={[0.4, 0, 0]} position={[0, -0.6, 0]}>
      <mesh position={[0, -0.17, 0]}>
        <boxGeometry args={[4, 0.26, 2.2]} />
        <Paint color="#fbf1dc" />
      </mesh>
      {[-0.92, 0.92].map((x) => (
        <mesh key={x} position={[x, -0.03, 0]}>
          <boxGeometry args={[1.76, 0.06, 1.9]} />
          <Paint color="#35b89a" />
        </mesh>
      ))}
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[0.06, 0.4, 2.1]} />
        <Paint color="#ffffff" />
      </mesh>
      {[
        { x: -1.5, color: '#ff8270', look: 1 },
        { x: 1.5, color: '#74ccff', look: -1 },
      ].map(({ x, color, look }) => (
        <group key={x} position={[x, 0.4, 0]}>
          <mesh>
            <boxGeometry args={[0.55, 0.8, 0.55]} />
            <Paint color={color} />
          </mesh>
          {[-0.1, 0.1].map((e) => (
            <mesh key={e} position={[e + look * 0.08, 0.16, 0.29]}>
              <sphereGeometry args={[0.05, 10, 8]} />
              <Paint color="#1d1445" />
            </mesh>
          ))}
        </group>
      ))}
      <BouncingBall />
    </group>
  </Floating>
)

/** La canoa fra due sassi, con la pagaia che va avanti e indietro. */
function Paddle() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = Math.sin(clock.elapsedTime * 2.6) * 0.6
  })
  return (
    <group ref={ref} position={[0, 0.75, 0]}>
      <group rotation={[0.55, 0, 0]}>
        <mesh position={[0, 0, 0.6]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.3, 10]} />
          <Paint color="#f3c98b" />
        </mesh>
        <mesh position={[0, 0, 1.4]}>
          <boxGeometry args={[0.3, 0.07, 0.5]} />
          <Paint color="#ffd43b" />
        </mesh>
      </group>
    </group>
  )
}
const CANOE_ROCKS = [
  { x: -1.5, z: -0.95, r: 0.42 },
  { x: 1.6, z: 0.8, r: 0.34 },
]
const CanoeRide = () => (
  <Floating>
    <group rotation={[0.25, 0, 0]} position={[0, -0.3, 0]}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[1.9, 0.42, 0.8]} />
        <Paint color="#fbf1dc" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.28, 0.05, 0]} rotation={[0, 0, (-s * Math.PI) / 2]}>
          <coneGeometry args={[0.4, 0.75, 4]} />
          <Paint color="#fbf1dc" />
        </mesh>
      ))}
      <mesh position={[0, 0.27, 0]}>
        <boxGeometry args={[1.7, 0.06, 0.56]} />
        <Paint color="#9a6238" />
      </mesh>
      <mesh position={[0, 0.75, 0]}>
        <boxGeometry args={[0.55, 0.9, 0.5]} />
        <Paint color="#ff8270" />
      </mesh>
      {[-0.11, 0.11].map((x) => (
        <mesh key={x} position={[x, 0.95, 0.26]}>
          <sphereGeometry args={[0.055, 12, 8]} />
          <Paint color="#1d1445" />
        </mesh>
      ))}
      <Paddle />
      {CANOE_ROCKS.map(({ x, z, r }) => (
        <mesh key={x} position={[x, 0, z]}>
          <dodecahedronGeometry args={[r]} />
          <Paint color="#b7aede" />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** Chi corre salta sopra un riccio. */
function Jumper() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = (clock.elapsedTime * 0.9) % 1
    ref.current.position.set(-1.2 + t * 2.4, 0.55 + Math.sin(t * Math.PI) * 1.1, 0)
    ref.current.rotation.z = -Math.sin(t * Math.PI * 2) * 0.25
  })
  return (
    <group ref={ref} position={[0, 1.2, 0]}>
      <mesh>
        <boxGeometry args={[0.62, 0.7, 0.55]} />
        <Paint color="#ff8270" />
      </mesh>
      {[-0.12, 0.12].map((z) => (
        <mesh key={z} position={[0.32, 0.1, z]}>
          <sphereGeometry args={[0.06, 12, 8]} />
          <Paint color="#1d1445" />
        </mesh>
      ))}
    </group>
  )
}
const Runner = () => (
  <Floating>
    <group rotation={[0.2, 0.5, 0]} position={[0, -0.5, 0]}>
      <mesh position={[0, -0.12, 0]}>
        <boxGeometry args={[3.6, 0.24, 1.1]} />
        <Paint color="#8fd06a" />
      </mesh>
      <mesh position={[0, -0.45, 0]}>
        <boxGeometry args={[3.6, 0.42, 1.1]} />
        <Paint color="#b5804f" />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <sphereGeometry args={[0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Paint color="#6b4428" />
      </mesh>
      <Jumper />
    </group>
  </Floating>
)

/** Una biglia che rotola verso il bersaglio e ci si ferma, poi da capo. */
function Rolling() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = (clock.elapsedTime * 0.45) % 1
    const s = 1 - (1 - Math.min(1, t * 1.4)) ** 2
    ref.current.position.set(0.15, 0.17, 0.95 - s * 1.55)
    ref.current.rotation.x = -s * 9
  })
  return (
    <group ref={ref} position={[0.15, 0.17, -0.6]}>
      <mesh>
        <sphereGeometry args={[0.17, 16, 12]} />
        <Paint color="#74ccff" />
      </mesh>
    </group>
  )
}
const Marbles = () => (
  <Floating>
    <group rotation={[0.38, 0.35, 0]} position={[0, -0.3, 0]} scale={1.15}>
      <mesh position={[0, -0.12, 0]}>
        <boxGeometry args={[1.7, 0.24, 2.8]} />
        <Paint color="#f3c98b" />
      </mesh>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.02, 0]}>
          <boxGeometry args={[0.16, 0.3, 2.8]} />
          <Paint color="#e5484d" />
        </mesh>
      ))}
      <mesh position={[0, 0.02, -1.45]}>
        <boxGeometry args={[1.96, 0.3, 0.16]} />
        <Paint color="#e5484d" />
      </mesh>
      {[0.55, 0.38, 0.21, 0.08].map((r, i) => (
        <mesh key={r} position={[0, 0.005 + i * 0.004, -0.75]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[r, 32]} />
          <Paint color={i % 2 ? '#fbf1dc' : i === 3 ? '#ffd43b' : '#e5484d'} />
        </mesh>
      ))}
      {[
        [-0.25, -0.62, '#ffd43b'],
        [0.32, -0.95, '#7bd88f'],
      ].map(([x, z, color]) => (
        <mesh key={String(color)} position={[Number(x), 0.17, Number(z)]}>
          <sphereGeometry args={[0.17, 16, 12]} />
          <Paint color={String(color)} />
        </mesh>
      ))}
      <mesh position={[-0.45, 0.2, 0.2]}>
        <cylinderGeometry args={[0.13, 0.13, 0.4, 16]} />
        <Paint color="#74ccff" />
      </mesh>
      <Rolling />
    </group>
  </Floating>
)

/** Un cono grande con tre palline e la ciliegina. */
const Gelato = () => (
  <Floating>
    <group position={[0, -0.25, 0]} scale={1.05}>
      <mesh position={[0, -0.75, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.52, 1.35, 20]} />
        <Paint color="#f0b05f" />
      </mesh>
      <mesh position={[0, -0.06, 0]}>
        <cylinderGeometry args={[0.6, 0.55, 0.16, 20]} />
        <Paint color="#ffc985" />
      </mesh>
      {[
        [0, 0.28, 0, 0.55, '#ff8fb8'],
        [0.03, 0.88, 0, 0.49, '#9bd469'],
        [-0.02, 1.4, 0, 0.42, '#ffe14d'],
        [0.03, 1.88, 0, 0.16, '#e5344d'],
      ].map(([x, y, z, r, color]) => (
        <mesh key={String(color)} position={[Number(x), Number(y), Number(z)]}>
          <sphereGeometry args={[Number(r), 20, 14]} />
          <Paint color={String(color)} />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** Le due bacchette battono sul tamburo, una alla volta. */
function Sticks() {
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (reducedMotion) return
    const beat = clock.elapsedTime * 7
    // Da ferme sfiorano la pelle del tamburo: il movimento può solo alzarle.
    if (right.current) right.current.rotation.z = 0.12 - Math.max(0, Math.sin(beat)) * 0.5
    if (left.current) left.current.rotation.z = -0.12 + Math.max(0, -Math.sin(beat)) * 0.5
  })
  return [-1, 1].map((side) => (
    // Il gruppo gira attorno alla mano: la punta è verso il centro del tamburo.
    <group key={side} ref={side < 0 ? left : right} position={[side * 1.35, 1.12, 0.25]} rotation={[0, 0, side * 0.12]}>
      <mesh position={[-side * 0.55, -0.12, 0]} rotation={[0, 0, Math.PI / 2 + side * 0.22]}>
        <cylinderGeometry args={[0.055, 0.055, 1.1, 10]} />
        <Paint color="#f0b05f" />
      </mesh>
      <mesh position={[-side * 1.08, -0.24, 0]}>
        <sphereGeometry args={[0.11, 14, 10]} />
        <Paint color="#fff4e0" />
      </mesh>
    </group>
  ))
}

/** Un tamburo da banda, con due note che volano. */
const Band = () => (
  <Floating>
    <group rotation={[0.3, 0.3, 0]} position={[0, -0.45, 0]}>
      <mesh>
        <cylinderGeometry args={[1, 1, 1, 32]} />
        <Paint color="#e5484d" />
      </mesh>
      {[-0.5, 0.5].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[1.07, 1.07, 0.16, 32]} />
          <Paint color="#ffd43b" />
        </mesh>
      ))}
      <mesh position={[0, 0.59, 0]}>
        <cylinderGeometry args={[0.94, 0.94, 0.03, 32]} />
        <Paint color="#fff4e0" />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6
        return (
          <mesh key={i} position={[Math.sin(a) * 1.01, 0, Math.cos(a) * 1.01]} rotation={[0, a, i % 2 ? 0.5 : -0.5]}>
            <boxGeometry args={[0.06, 0.92, 0.05]} />
            <Paint color="#fff4e0" />
          </mesh>
        )
      })}
      <Sticks />
    </group>
    {[
      [-1.15, 1.25, '#74ccff'],
      [1.1, 1.5, '#7bd88f'],
    ].map(([x, y, color]) => (
      <group key={String(color)} position={[Number(x), Number(y), 0]} rotation={[0, 0, -0.15]}>
        <mesh scale={[1.25, 1, 1]}>
          <sphereGeometry args={[0.17, 16, 12]} />
          <Paint color={String(color)} />
        </mesh>
        <mesh position={[0.18, 0.35, 0]}>
          <boxGeometry args={[0.06, 0.7, 0.06]} />
          <Paint color={String(color)} />
        </mesh>
        <mesh position={[0.31, 0.62, 0]} rotation={[0, 0, -0.5]}>
          <boxGeometry args={[0.32, 0.1, 0.06]} />
          <Paint color={String(color)} />
        </mesh>
      </group>
    ))}
  </Floating>
)

/** Una macchinina che gira attorno al semaforo della fiera. */
function Lap({ from, color }: { from: number; color: string }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = from + clock.elapsedTime * 1.1
  })
  return (
    <group ref={ref} rotation={[0, from, 0]}>
      <group position={[1.32, -0.5, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.85}>
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[1.1, 0.32, 0.62]} />
          <Paint color={color} />
        </mesh>
        <mesh position={[-0.08, 0.58, 0]}>
          <boxGeometry args={[0.56, 0.3, 0.52]} />
          <Paint color="#e4f6ff" />
        </mesh>
        {[-0.34, 0.34].flatMap((x) =>
          [-0.3, 0.3].map((z) => (
            <mesh key={`${x}${z}`} position={[x, 0.15, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.15, 0.15, 0.12, 14]} />
              <Paint color="#33295c" />
            </mesh>
          )),
        )}
        {[-0.18, 0.18].map((z) => (
          <mesh key={z} position={[0.56, 0.32, z]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <Paint color="#fff4b0" />
          </mesh>
        ))}
      </group>
    </group>
  )
}
const Traffic = () => (
  <Floating>
    <group rotation={[0.22, 0, 0]} position={[0, -0.25, 0]}>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 1.3, 12]} />
        <Paint color="#33295c" />
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <boxGeometry args={[0.56, 1.4, 0.44]} />
        <Paint color="#33295c" />
      </mesh>
      {['#ff4d5e', '#ffd43b', '#5fd07a'].map((color, i) => (
        <mesh key={color} position={[0, 1.68 - i * 0.43, 0.2]}>
          <sphereGeometry args={[0.17, 16, 12]} />
          <Paint color={color} />
        </mesh>
      ))}
      <Lap from={0.4} color="#ff8270" />
      <Lap from={0.4 + (Math.PI * 2) / 3} color="#74ccff" />
      <Lap from={0.4 + (Math.PI * 4) / 3} color="#ffd43b" />
    </group>
  </Floating>
)

/** Il magnete appeso al suo filo, con una papera appena pescata. */
const Fishing = () => (
  <Floating>
    <group position={[0, -1.25, 0]} scale={1.7}>
      <group position={[0, 0.62, 0]} scale={1.15}>
        <Magnet />
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 1.2, 8]} />
          <Paint color="#33295c" />
        </mesh>
      </group>
      <group position={[-0.06, -0.02, 0]}>
        <DuckPrize />
      </group>
    </group>
  </Floating>
)

/** La miccia: una curva che esce dal tappo della bomba. */
const FUSE = new CatmullRomCurve3([
  new Vector3(0, 1.42, 0),
  new Vector3(0.08, 1.75, 0),
  new Vector3(0.42, 1.95, 0),
  new Vector3(0.8, 1.86, 0),
])
/** La scintilla in cima alla miccia: trema e gira. */
function Spark() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = clock.elapsedTime
    ref.current.rotation.set(t * 3, t * 5, 0)
    ref.current.scale.setScalar(1 + Math.sin(t * 23) * 0.16)
  })
  return (
    <group position={[0.96, 1.82, 0]}>
      <group ref={ref}>
        <mesh>
          <octahedronGeometry args={[0.2]} />
          <meshStandardMaterial color="#ffd43b" emissive="#ff9f1c" emissiveIntensity={0.7} flatShading />
        </mesh>
      </group>
    </group>
  )
}
/** I coriandoli che le stanno intorno: [x, y, z, colore]. */
const BITS: [number, number, number, string][] = [
  [-1.65, 0.9, 0.3, '#ffd43b'],
  [1.6, 0.55, 0.5, '#74ccff'],
  [-1.5, -0.75, 0.7, '#ffa6d5'],
  [1.55, -0.7, 0.2, '#c6ee52'],
  [-0.95, 1.65, -0.2, '#74ccff'],
]

/** La bomba di coriandoli, con la faccina e la miccia accesa. */
const Wires = () => (
  <Floating>
    <group position={[0, -0.35, 0]}>
      <mesh>
        <sphereGeometry args={[1.15, 28, 20]} />
        <Paint color="#4a3aa8" />
      </mesh>
      <mesh position={[0, 1.24, 0]}>
        <cylinderGeometry args={[0.4, 0.46, 0.34, 20]} />
        <Paint color="#ffd43b" />
      </mesh>
      <mesh>
        <tubeGeometry args={[FUSE, 20, 0.07, 8]} />
        <Paint color="#f2dfae" />
      </mesh>
      <Spark />
      {[-0.38, 0.38].map((x) => (
        <group key={x} position={[x, 0.2, 1.04]}>
          <mesh>
            <sphereGeometry args={[0.2, 16, 12]} />
            <Paint color="#ffffff" />
          </mesh>
          <mesh position={[0, 0, 0.15]}>
            <sphereGeometry args={[0.1, 12, 10]} />
            <Paint color="#1d1445" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.12, 1.11]} rotation={[0.1, 0, Math.PI]}>
        <torusGeometry args={[0.2, 0.045, 8, 16, Math.PI]} />
        <Paint color="#ffffff" />
      </mesh>
      {BITS.map(([x, y, z, color], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[i, i * 1.7, i * 0.6]}>
          <boxGeometry args={[0.24, 0.34, 0.04]} />
          <Paint color={color} />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** Un tubo di vetro che fa una curva sopra al bicchiere: dalla sinistra viene avanti e poi scende. */
const PIPE = new CatmullRomCurve3([
  new Vector3(-1.6, 1.82, 0),
  new Vector3(-0.75, 1.82, 0),
  new Vector3(-0.2, 1.7, 0),
  new Vector3(0, 1.3, 0),
  new Vector3(0, 1, 0),
])
/** La goccia che cade dal tubo nella granita. */
function Drop() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const part = (clock.elapsedTime * 1.4) % 1
    ref.current.position.y = 0.74 - part * part * 0.4
    ref.current.scale.setScalar(Math.min(1, part * 5))
  })
  return (
    <group ref={ref} position={[0, 0.6, 0]}>
      <mesh>
        <sphereGeometry args={[0.13, 12, 10]} />
        <Paint color="#ff5a72" />
      </mesh>
    </group>
  )
}
/** Una granita alla fragola sotto al suo tubo. */
const Pipes = () => (
  <Floating>
    <group position={[0.15, -0.35, 0]}>
      <mesh>
        <tubeGeometry args={[PIPE, 28, 0.23, 14]} />
        <Paint color="#ff5a72" />
      </mesh>
      {[
        { at: [-1.6, 1.82, 0], turn: Math.PI / 2 },
        { at: [0, 1, 0], turn: 0 },
      ].map(({ at: [x, y, z], turn }) => (
        <mesh key={x} position={[x!, y!, z!]} rotation={[0, 0, turn]}>
          <cylinderGeometry args={[0.34, 0.34, 0.22, 18]} />
          <Paint color="#ffc94d" />
        </mesh>
      ))}
      <mesh position={[0, -0.92, 0]}>
        <cylinderGeometry args={[0.82, 0.58, 1.3, 24]} />
        <Paint color="#74ccff" />
      </mesh>
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[0.9, 0.9, 0.12, 24]} />
        <Paint color="#ffffff" />
      </mesh>
      <mesh position={[0, -0.19, 0]} scale={[1, 0.5, 1]}>
        <sphereGeometry args={[0.76, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Paint color="#ff8fa0" />
      </mesh>
      <mesh position={[0.62, 0.3, 0.1]} rotation={[0, 0, -0.35]}>
        <cylinderGeometry args={[0.07, 0.07, 1.1, 10]} />
        <Paint color="#ffd43b" />
      </mesh>
      <Drop />
    </group>
  </Floating>
)

/** Dove stanno i popcorn in cima al secchiello: [x, y, z, grandezza]. */
const CORNS: [number, number, number, number][] = [
  [-0.62, 0.78, 0.3, 0.34],
  [0, 0.76, 0.62, 0.36],
  [0.62, 0.78, 0.25, 0.34],
  [-0.4, 0.8, -0.5, 0.35],
  [0.4, 0.8, -0.5, 0.35],
  [-0.22, 1.12, 0.08, 0.36],
  [0.3, 1.1, 0.1, 0.33],
  [0.02, 1.4, -0.1, 0.32],
]
/** Un popcorn: tre pallette bianche attaccate e il cuore giallo. */
const Corn = ({ size = 0.34 }: { size?: number }) => (
  <group scale={size}>
    {[
      [-0.45, 0.1, 0],
      [0.45, 0.15, 0.1],
      [0, -0.3, 0.35],
      [0, 0.45, -0.2],
    ].map(([x, y, z], i) => (
      <mesh key={i} position={[x!, y!, z!]}>
        <sphereGeometry args={[0.62, 12, 10]} />
        <Paint color={i === 2 ? '#ffe08a' : '#fffaf0'} />
      </mesh>
    ))}
  </group>
)
/** Un popcorn che salta su e ricade nel secchiello. */
function Jumping({ x, delay }: { x: number; delay: number }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const part = (clock.elapsedTime * 0.75 + delay) % 1
    ref.current.position.y = 1.35 + 3 * part * (1 - part)
    ref.current.rotation.z = part * 5
  })
  return (
    <group ref={ref} position={[x, 1.9, 0]}>
      <Corn size={0.24} />
    </group>
  )
}
/** Lo spicchio di quadrante di un colore, da un angolo a un altro (0 = a destra, si gira in senso antiorario). */
const Wedge = ({ from, to, color }: { from: number; to: number; color: string }) => (
  <mesh position={[0, 0, 0.07]}>
    <ringGeometry args={[0.36, 0.56, 24, 1, from, to - from]} />
    <Paint color={color} />
  </mesh>
)
function Needle() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.z = Math.sin(clock.elapsedTime * 2.6) * 1.05
  })
  return (
    <group ref={ref} position={[0, 0, 0.12]}>
      <mesh position={[0, 0.27, 0]}>
        <boxGeometry args={[0.07, 0.54, 0.04]} />
        <Paint color="#1d1445" />
      </mesh>
    </group>
  )
}
const STRIPES = 14
/** Un secchiello a righe pieno di popcorn, con il suo quadrante davanti. */
const Popcorn = () => (
  <Floating>
    <group position={[0, -0.6, 0]}>
      {Array.from({ length: STRIPES }, (_, i) => (
        <mesh key={i} position={[0, -0.2, 0]}>
          <cylinderGeometry args={[1.12, 0.82, 1.9, 4, 1, false, (i * 2 * Math.PI) / STRIPES, (2 * Math.PI) / STRIPES]} />
          <Paint color={i % 2 ? '#ffffff' : '#ef4a55'} />
        </mesh>
      ))}
      {CORNS.map(([x, y, z, size]) => (
        <group key={`${x},${z}`} position={[x, y, z]} rotation={[x * 3, z * 4, x * 2]}>
          <Corn size={size} />
        </group>
      ))}
      <Jumping x={-0.35} delay={0} />
      <Jumping x={0.4} delay={0.5} />
      <group position={[0, -0.12, 1.13]} rotation={[-0.156, 0, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.74, 0.74, 0.1, 32]} />
          <Paint color="#ffc94d" />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <circleGeometry args={[0.62, 32]} />
          <Paint color="#fff3d6" />
        </mesh>
        <Wedge from={0.35} to={0.95} color="#ef4a55" />
        <Wedge from={1.2} to={1.95} color="#4cc96a" />
        <Wedge from={2.25} to={2.75} color="#4aa8ff" />
        <Needle />
        <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.1, 16]} />
          <Paint color="#ef4a55" />
        </mesh>
      </group>
    </group>
  </Floating>
)

/** La forcina che cerca il punto giusto, e poi torna indietro. */
function Hairpin() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.9
  })
  return (
    <group ref={ref} position={[0, 0, 0.2]}>
      {[-0.05, 0.05].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.84, 8]} />
          <Paint color="#fff3d6" />
        </mesh>
      ))}
      <mesh position={[0, 0.9, 0]}>
        <octahedronGeometry args={[0.16]} />
        <Paint color="#ff8fc7" />
      </mesh>
    </group>
  )
}
/** I gettoni in cima allo scrigno: [x, z, giro]. */
const TOKENS: [number, number, number][] = [
  [-0.85, 0.2, 0.3],
  [-0.42, 0.34, -0.2],
  [0.05, 0.18, 0.15],
  [0.5, 0.33, -0.3],
  [0.9, 0.15, 0.2],
  [-0.6, -0.25, 0.1],
  [0.3, -0.28, -0.15],
]
/** Uno scrigno socchiuso pieno di gettoni, con la forcina nella serratura. */
const Chest = () => (
  <Floating>
    <group position={[0, -0.35, 0]}>
      <mesh position={[0, -0.35, 0]}>
        <boxGeometry args={[2.7, 1.4, 1.6]} />
        <Paint color="#c9773f" />
      </mesh>
      {[-1.02, 1.02].map((x) => (
        <mesh key={x} position={[x, -0.35, 0]}>
          <boxGeometry args={[0.28, 1.44, 1.66]} />
          <Paint color="#ffc94d" />
        </mesh>
      ))}
      {/* Il fondo scuro, dove stanno i gettoni. */}
      <mesh position={[0, 0.37, 0]}>
        <boxGeometry args={[2.42, 0.05, 1.32]} />
        <Paint color="#7a3f1c" />
      </mesh>
      {TOKENS.map(([x, z, tilt], i) => (
        <mesh key={i} position={[x, 0.42, z]} rotation={[1.1 + tilt, 0, tilt]}>
          <cylinderGeometry args={[0.24, 0.24, 0.07, 18]} />
          <Paint color="#ffd43b" />
        </mesh>
      ))}
      {/* Il coperchio, aperto: gira sullo spigolo di dietro. */}
      <group position={[0, 0.43, -0.82]} rotation={[-0.85, 0, 0]}>
        <mesh position={[0, 0, 0.8]} rotation={[0, 0, Math.PI / 2]} scale={[0.75, 1, 1]}>
          <cylinderGeometry args={[0.8, 0.8, 2.7, 24, 1, false, 0, Math.PI]} />
          <Paint color="#dc8a4e" />
        </mesh>
        <mesh position={[0, 0, 0.8]}>
          <boxGeometry args={[2.72, 0.1, 1.62]} />
          <Paint color="#ffc94d" />
        </mesh>
        <mesh position={[0, -0.05, 0.8]}>
          <boxGeometry args={[2.4, 0.04, 1.3]} />
          <Paint color="#a85d2c" />
        </mesh>
      </group>
      <group position={[0, -0.36, 0.83]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.56, 0.56, 0.14, 32]} />
          <Paint color="#ffc94d" />
        </mesh>
        <mesh position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.4, 0.4, 0.14, 28]} />
          <Paint color="#ef4a55" />
        </mesh>
        <mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.13, 0.13, 0.12, 16]} />
          <Paint color="#1d1445" />
        </mesh>
        <Hairpin />
      </group>
    </group>
  </Floating>
)

/** La sagoma di un biglietto, con i due morsi dove si strappa. */
const TICKET = (() => {
  const shape = new Shape()
  shape.moveTo(-1.3, -0.65)
  shape.absarc(-0.62, -0.65, 0.15, Math.PI, 0, true)
  shape.lineTo(1.3, -0.65)
  shape.lineTo(1.3, 0.65)
  shape.absarc(-0.62, 0.65, 0.15, 0, Math.PI, true)
  shape.lineTo(-1.3, 0.65)
  return shape
})()
const STAR = (() => {
  const shape = new Shape()
  shape.moveTo(0, 0.38)
  for (let i = 1; i < 10; i++) {
    const r = i % 2 ? 0.17 : 0.38
    shape.lineTo(r * Math.sin((i * Math.PI) / 5), r * Math.cos((i * Math.PI) / 5))
  }
  return shape
})()
/** Tre biglietti a ventaglio: colore, posto, e quanto sono girati. */
const FAN = [
  { color: '#5cc8ff', at: [-0.35, 0.55, -0.42], turn: 0.42 },
  { color: '#ff8fc7', at: [0, 0.1, -0.14], turn: 0.12 },
  { color: '#ffd43b', at: [0.2, -0.42, 0.14], turn: -0.18 },
] as const
const Tickets = () => (
  <Floating>
    {FAN.map(({ color, at: [x, y, z], turn }, i) => (
      <group key={color} position={[x, y, z]} rotation={[0, 0, turn]}>
        <mesh>
          <extrudeGeometry args={[TICKET, { depth: 0.1, bevelEnabled: false, curveSegments: 16 }]} />
          <Paint color={color} />
        </mesh>
        {/* La riga tratteggiata, davanti e dietro. */}
        {[-0.3, -0.1, 0.1, 0.3].map((dash) => (
          <mesh key={dash} position={[-0.62, dash, 0.05]}>
            <boxGeometry args={[0.05, 0.1, 0.13]} />
            <Paint color="#1d1445" />
          </mesh>
        ))}
        {i === 2 && (
          <mesh position={[0.35, 0, -0.03]}>
            <extrudeGeometry args={[STAR, { depth: 0.16, bevelEnabled: false }]} />
            <Paint color="#ef4a55" />
          </mesh>
        )}
      </group>
    ))}
  </Floating>
)

/** I tasti accesi del pannello, in ordine: riga, colonna, riga. */
const PRESSED = [
  [-0.62, 0.62],
  [-0.62, 0],
  [0.62, 0],
  [0.62, -0.62],
] as const
const KEYS = [-0.62, 0, 0.62].flatMap((x) => [-0.62, 0, 0.62].map((y) => [x, y] as const))
/** La macchina dei premi: nove tasti, quattro accesi e uniti dalla strada, e l'insegna con le lampadine. */
const PrizePanel = () => (
  <Floating>
    <group position={[0, -0.18, 0]}>
      <mesh>
        <boxGeometry args={[2.3, 2.3, 0.7]} />
        <Paint color="#3aa6a0" />
      </mesh>
      <mesh position={[0, 0, 0.36]}>
        <boxGeometry args={[2, 2, 0.06]} />
        <Paint color="#1d1445" />
      </mesh>
      {KEYS.map(([x, y], i) => (
        <mesh key={i} position={[x, y, 0.46]}>
          <boxGeometry args={[0.48, 0.48, 0.18]} />
          <Paint color={PRESSED.some(([a, b]) => a === x && b === y) ? '#ff8fc7' : '#fff6df'} />
        </mesh>
      ))}
      {PRESSED.slice(1).map(([x, y], i) => {
        const [a, b] = PRESSED[i]!
        return (
          <mesh key={i} position={[(a + x) / 2, (b + y) / 2, 0.58]}>
            <boxGeometry args={[Math.abs(a - x) + 0.16, Math.abs(b - y) + 0.16, 0.05]} />
            <Paint color="#ffd43b" />
          </mesh>
        )
      })}
      <mesh position={[0, 1.38, 0]}>
        <boxGeometry args={[2.3, 0.46, 0.5]} />
        <Paint color="#ef4a55" />
      </mesh>
      {[-0.8, -0.4, 0, 0.4, 0.8].map((x) => (
        <mesh key={x} position={[x, 1.38, 0.28]}>
          <sphereGeometry args={[0.11, 16, 12]} />
          <Paint color="#ffd43b" />
        </mesh>
      ))}
    </group>
  </Floating>
)

/** Il ladro con la mascherina, il sacco in spalla e una caramella che gli scappa. */
const CandyThief = () => (
  <Floating>
    <mesh position={[-0.25, -0.2, 0]}>
      <sphereGeometry args={[0.95, 28, 20]} />
      <Paint color="#4be0b0" />
    </mesh>
    <mesh position={[-0.25, 0.02, 0.12]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1.5]}>
      <torusGeometry args={[0.72, 0.2, 10, 28]} />
      <Paint color="#1d1445" />
    </mesh>
    {[-0.55, 0.05].map((x) => (
      <group key={x} position={[x, 0.04, 0.98]}>
        <mesh>
          <sphereGeometry args={[0.17, 16, 12]} />
          <Paint color="#ffffff" />
        </mesh>
        <mesh position={[0.05, 0, 0.13]}>
          <sphereGeometry args={[0.08, 12, 9]} />
          <Paint color="#1d1445" />
        </mesh>
      </group>
    ))}
    <group position={[0.95, -0.42, -0.35]}>
      <mesh>
        <sphereGeometry args={[0.66, 20, 14]} />
        <Paint color="#c98a4b" />
      </mesh>
      <mesh position={[0, 0.72, 0]}>
        <coneGeometry args={[0.3, 0.4, 12]} />
        <Paint color="#a5683a" />
      </mesh>
      <mesh position={[0, 0.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.2, 0.06, 8, 18]} />
        <Paint color="#e5344d" />
      </mesh>
    </group>
    <group position={[0.75, 1.05, 0.1]} rotation={[0, 0, 0.4]}>
      <mesh>
        <sphereGeometry args={[0.27, 16, 12]} />
        <Paint color="#ff8fc7" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.38, 0, 0]} rotation={[0, 0, (side * Math.PI) / 2]}>
          <coneGeometry args={[0.2, 0.27, 10]} />
          <Paint color="#ffd43b" />
        </mesh>
      ))}
    </group>
  </Floating>
)

const SCENES: Record<GameId, () => ReactNode> = {
  traghetto: Ferry,
  fetta: Cake,
  luci: Lights,
  torre: Tower,
  cilindri: Cups,
  valigia: Suitcase,
  rullo: Roller,
  trenino: Train,
  tennis: Tennis,
  canoa: CanoeRide,
  corsa: Runner,
  biglie: Marbles,
  gelati: Gelato,
  banda: Band,
  ingorgo: Traffic,
  pesca: Fishing,
  filo: Wires,
  tubi: Pipes,
  popcorn: Popcorn,
  scrigno: Chest,
  biglietto: Tickets,
  pannello: PrizePanel,
  ladro: CandyThief,
}

/** Un gioco senza scena sua (uno nuovo, che l'app non conosce ancora) usa quella del Traghetto. */
const isKnown = (id: string): id is GameId => Object.hasOwn(SCENES, id)

export default function GameScene({ game }: { game: string }) {
  const Scene = isKnown(game) ? SCENES[game] : Ferry
  return (
    <Canvas flat dpr={[1, 2]} frameloop={reducedMotion ? 'demand' : 'always'} camera={{ position: [0, 2.8, 6.4], fov: 37 }}>
      <ambientLight intensity={1.5} />
      <directionalLight position={[4, 6, 5]} intensity={2.4} />
      <Scene />
    </Canvas>
  )
}
