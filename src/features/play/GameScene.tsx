import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, useState, type ReactNode } from 'react'
import type { Group } from 'three'
import { AVATAR_SHAPES } from '../../../shared/avatar.ts'
import type { GameId } from '../../../shared/games.ts'
import { Friend } from './scene/Friend.tsx'
import { Model } from './scene/models.tsx'
import { quickStart } from './scene/Toon.tsx'
import { Sea } from './scene/Water.tsx'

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

type MovingProps = {
  /** Lo sposta a ogni fotogramma, dai secondi passati. */
  move: (it: Group, t: number) => void
  at?: [number, number, number]
  turn?: [number, number, number]
  scale?: number | [number, number, number]
  children: ReactNode
}
/** Un pezzo che si muove da solo; chi preferisce meno animazioni lo vede fermo al suo posto. */
function Moving({ move, at, turn, scale, children }: MovingProps) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) move(ref.current, clock.elapsedTime)
  })
  return (
    <group ref={ref} position={at} rotation={turn} scale={scale}>
      {children}
    </group>
  )
}
/** Quanto manca alla fine del giro, da 0 a 1. */
const part = (t: number, seconds: number, from = 0) => (t / seconds + from) % 1

const Ferry = () => (
  <>
    <Floating sway={0.05}>
      <Model pack="boat" name="boat" tint="#ff5a5f" />
    </Floating>
    <Sea radius={2.1} level={-0.1} yawAt={yawAt} />
  </>
)

/** Le luci dell'insegna: accesa e spenta, come nel gioco. */
const LAMPS = [
  ['#ffd43b', '#8a6a4e'],
  ['#ff8270', '#8c4a68'],
  ['#ffa6d5', '#8d5b93'],
  ['#74ccff', '#4a6fa6'],
  ['#c6ee52', '#6f7f58'],
  ['#ffa63d', '#8d5b50'],
] as const
/** L'ordine in cui si accendono. */
const TUNE = [1, 4, 0, 5, 3, 2]
function Sign() {
  const [step, setStep] = useState(0)
  useFrame(({ clock }) => {
    if (!reducedMotion) setStep(Math.floor(clock.elapsedTime * 1.4) % TUNE.length)
  })
  return LAMPS.map(([on, off], i) => {
    const lit = TUNE[step] === i
    return (
      <group key={on} position={[((i % 3) - 1) * 0.82, i < 3 ? 0.38 : -0.38, 0.32]}>
        <Model pack="lights" name={AVATAR_SHAPES[i]!} tint={lit ? on : off} />
        {lit && <Model pack="lights" name="halo" />}
      </group>
    )
  })
}
/** Il tendone di notte: l'insegna con le sei facce che si accendono una alla volta. */
const Lights = () => (
  <Floating>
    <group position={[0, -0.45, 0]} scale={0.98}>
      <Model pack="lights" name="booth" />
      <Sign />
    </group>
  </Floating>
)

/** I peluche impilati, e il gattino che scende dalla gru. */
const Tower = () => (
  <Floating>
    <group position={[0, -1.6, 0]} scale={0.83}>
      <Model pack="plush" name="tower" />
      <Moving
        at={[0.05, 3.1, 0]}
        move={(it, t) => {
          it.position.set(Math.sin(t * 1.7) * 0.32, 3.12, 0)
          it.rotation.z = Math.cos(t * 1.7) * 0.09
        }}
      >
        <Model pack="plush" name="kitten" />
      </Moving>
    </group>
  </Floating>
)

/** Tre cilindri sul tavolo: quello di mezzo si alza e fa vedere la stella. */
const Cups = () => (
  <Floating>
    <group position={[0, -0.75, 0]}>
      <Model pack="cups" name="table" />
      {[-1.17, 1.17].map((x) => (
        <group key={x} position={[x, 0.03, 0]}>
          <Model pack="cups" name="cup" />
        </group>
      ))}
      <group position={[0, 0.4, 0]}>
        <Model pack="cups" name="star" />
      </group>
      <Moving
        at={[0, 1, 0]}
        move={(it, t) => {
          it.position.y = 0.98 + Math.sin(t * 1.5) * 0.12
          it.rotation.z = Math.sin(t * 1.5 + 0.6) * 0.07
        }}
      >
        <Model pack="cups" name="cup" />
      </Moving>
    </group>
  </Floating>
)

/** La valigia aperta: l'ultimo premio scende al suo posto. */
const Suitcase = () => (
  <Floating>
    <group rotation={[0.42, 0, 0]} position={[0, -0.75, 0.2]} scale={1.05}>
      <Model pack="suitcase" name="suitcase" />
      <Moving at={[0, 0.5, 0]} move={(it, t) => void (it.position.y = 0.75 * Math.max(0, 1 - part(t, 2.6) * 1.8) ** 2)}>
        <Model pack="suitcase" name="falling" />
      </Moving>
    </group>
  </Floating>
)

/** Il blocco sulla pedana 3 × 3: le caselle già toccate sono colorate. */
const PAINTED = new Set(['0,0', '1,0', '2,0', '2,1', '1,1'])
const Roller = () => (
  <Floating>
    <group rotation={[0.2, 0.6, 0]} position={[0, -0.85, 0]} scale={0.8}>
      {[-1, 0, 1].flatMap((x) =>
        [-1, 0, 1].map((z) => (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <Model pack="roller" name="tile" tint={PAINTED.has(`${x + 1},${z + 1}`) ? '#ffa6d5' : '#fff4e0'} />
          </group>
        )),
      )}
      {/* Si piega sullo spigolo e torna su: si capisce che rotola, senza uscire dalla pedana. */}
      <Moving at={[0.45, 0, 0]} move={(it, t) => void (it.rotation.z = -Math.max(0, Math.sin(t * 1.6)) * 0.5)}>
        <Model pack="roller" name="block" tint="#ff8270" />
      </Moving>
    </group>
  </Floating>
)

/** La locomotiva con chi la guida e un vagone, e un gettone che gira. */
function SpinningCoin() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = clock.elapsedTime * 2
  })
  return (
    <group ref={ref} position={[-0.5, 0.98, 0]}>
      <Model pack="loco" name="coin" />
    </group>
  )
}
const Train = () => (
  <Floating>
    <group position={[0, -0.95, 0]} scale={2}>
      <group position={[0.47, 0, 0]}>
        <Model pack="loco" name="loco" tint="#ff8270" />
        <Friend at={[-0.2, 0.75, 0]} size={0.235} color="#ffd43b" shape="tondo" up={0.2} />
      </group>
      <group position={[-0.5, 0, 0]}>
        <Model pack="loco" name="wagon" tint="#74ccff" />
      </group>
      <SpinningCoin />
    </group>
  </Floating>
)

/** Due racchette incrociate e la pallina che ci rimbalza sopra. */
function BouncingBall() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = (clock.elapsedTime * 1.1) % 1
    ref.current.position.y = 1.05 + 2.4 * t * (1 - t)
    ref.current.rotation.z = -clock.elapsedTime * 2.5
  })
  return (
    <group ref={ref} position={[0, 1.4, 0]} scale={0.8}>
      <Model pack="racket" name="ball" />
    </group>
  )
}
const Tennis = () => (
  <Floating>
    {[-1, 1].map((side) => (
      <group key={side} position={[side * -0.62, -1.25, side * 0.09]} rotation={[0, 0, side * -0.62]} scale={1.55}>
        <Model pack="racket" name="racket" tint={side > 0 ? '#ffd43b' : '#74ccff'} />
      </group>
    ))}
    <BouncingBall />
  </Floating>
)

/** La canoa sull'acqua, con la pagaia che va avanti e indietro. */
function Paddle() {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = -1.15 + Math.sin(clock.elapsedTime * 2.4) * 0.5
  })
  return (
    <group ref={ref} position={[0.12, 0.72, 0.42]} rotation={[0, -1.15, 0]}>
      <group rotation={[0, 0, -0.62]}>
        <Model pack="canoe" name="paddle" tint="#ffd43b" />
      </group>
    </group>
  )
}
const CanoeRide = () => (
  <>
    <Floating sway={0.05}>
      <Model pack="canoe" name="canoe" tint="#ff8270" />
      <Friend at={[-0.08, 0.62, 0]} size={0.4} color="#ffd43b" shape="tondo" up={0.15} />
      <Paddle />
    </Floating>
    <Sea radius={2.1} level={-0.02} yawAt={yawAt} />
  </>
)

/** Chi corre salta sopra al riccio. */
const Runner = () => (
  <Floating>
    <group position={[0, -1.05, 0]} scale={1.25}>
      <group position={[0.05, 0, 0]}>
        <Model pack="hedgehog" name="hedgehog" />
      </group>
      {[
        [-1.1, 0.15],
        [1.3, -0.25],
      ].map(([x, z]) => (
        <group key={x} position={[x!, 0, z!]}>
          <Model pack="hedgehog" name="tuft" />
        </group>
      ))}
      <Moving
        at={[0, 1.5, 0]}
        move={(it, t) => {
          const p = part(t, 1.3)
          it.position.set(-1.15 + p * 2.3, 0.62 + Math.sin(p * Math.PI) * 1.05, 0)
          it.rotation.z = Math.cos(p * Math.PI) * 0.3
        }}
      >
        {/* Un po' di tre quarti, così si vede la faccia. */}
        <group rotation={[0, -0.75, 0]}>
          <Friend size={0.4} color="#ff8270" shape="goccia" up={0.15} />
          <group position={[0, -0.47, 0]} scale={1.25}>
            <Model pack="friends" name="feet" />
          </group>
        </group>
      </Moving>
    </group>
  </Floating>
)

/** Una biglia che rotola verso il bersaglio e ci si ferma, poi da capo. */
const Marbles = () => (
  <Floating>
    <group rotation={[0.42, 0.3, 0]} position={[0, -0.1, 0]} scale={1.02}>
      <Model pack="marbles" name="lane" />
      {[
        [-0.3, -0.62, '#ffd43b'],
        [0.4, -1.02, '#6fd98a'],
      ].map(([x, z, color]) => (
        <group key={color} position={[Number(x), 0.22, Number(z)]} rotation={[Number(x) * 3, 0, 0.6]}>
          <Model pack="marbles" name="marble" tint={String(color)} />
        </group>
      ))}
      <Moving
        at={[0.2, 0.22, -0.45]}
        move={(it, t) => {
          const s = 1 - (1 - Math.min(1, part(t, 2.4) * 1.4)) ** 2
          it.position.z = 1.35 - s * 1.8
          it.rotation.x = -s * 8
        }}
      >
        <Model pack="marbles" name="marble" tint="#4aa8ff" />
      </Moving>
    </group>
  </Floating>
)

/** Un cono grande con tre palline e la ciliegina. */
const Gelato = () => (
  <Floating>
    <group position={[0, -0.45, 0]} scale={0.92}>
      <Model pack="gelato" name="gelato" />
    </group>
  </Floating>
)

/** Un tamburo da banda: le bacchette battono una alla volta, e volano due note. */
const Band = () => (
  <Floating>
    <group rotation={[0.25, 0.2, 0]} position={[0, -0.7, 0]}>
      <Model pack="drum" name="drum" />
      {[-1, 1].map((side) => (
        // Le bacchette girano attorno alla mano: da ferme la punta sfiora la pelle, il movimento può solo alzarle.
        <group key={side} position={[side * 1.3, 1.13, 0.35]} rotation={[0, side < 0 ? 0.25 : Math.PI - 0.25, 0]}>
          <Moving turn={[0, 0, -0.4]} move={(it, t) => void (it.rotation.z = -0.4 + Math.max(0, Math.sin(t * 7) * side) * 0.6)}>
            <Model pack="drum" name="stick" />
          </Moving>
        </group>
      ))}
    </group>
    {[
      { at: [-1.2, 0.8, 0], color: '#74ccff', from: 0 },
      { at: [1.05, 1, 0], color: '#6fd98a', from: 0.5 },
    ].map(({ at: [x, y, z], color, from }) => (
      <Moving key={color} at={[x!, y!, z!]} move={(it, t) => void (it.position.y = y! + Math.sin(t * 2.4 + from * 6) * 0.14)}>
        <Model pack="drum" name="note" tint={color} />
      </Moving>
    ))}
  </Floating>
)

/** Il semaforo della fiera con tre macchinine che gli girano attorno. */
function Lap({ from, color }: { from: number; color: string }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = from + clock.elapsedTime * 1.1
  })
  return (
    <group ref={ref} rotation={[0, from, 0]}>
      <group position={[1.32, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.72}>
        <Model pack="jam" name="racer" tint={color} />
      </group>
    </group>
  )
}
const Traffic = () => (
  <Floating>
    <group rotation={[0.18, 0, 0]} position={[0, -0.95, 0]}>
      <Model pack="jam" name="signal" />
      {['#ff8270', '#74ccff', '#ffd43b'].map((color, i) => (
        <Lap key={color} from={0.4 + (i * Math.PI * 2) / 3} color={color} />
      ))}
    </group>
  </Floating>
)

/** Il magnete appeso al suo filo, con una papera appena pescata. */
const Fishing = () => (
  <Floating>
    <group position={[0, -1.25, 0]} scale={1.7}>
      <group position={[0, 0.62, 0]} scale={1.15}>
        <Model pack="duck" name="magnet" />
        <mesh position={[0, 1.42, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 1.2, 8]} />
          <meshBasicMaterial color="#33295c" />
        </mesh>
      </group>
      <group position={[-0.06, -0.02, 0]}>
        <Model pack="duck" name="papera" />
      </group>
    </group>
  </Floating>
)

/** I coriandoli attorno alla bomba: [x, y, z, colore]. */
const BITS: [number, number, number, string][] = [
  [-1.6, 0.75, 0.3, '#ffd43b'],
  [1.55, 0.3, 0.5, '#74ccff'],
  [-1.5, -0.75, 0.7, '#ffa6d5'],
  [1.5, -0.85, 0.2, '#c6ee52'],
  [-0.95, 1.55, -0.2, '#ff8270'],
]
/** La bomba di coriandoli con la miccia accesa, e le forbici pronte a tagliarla. */
const Wires = () => (
  <Floating>
    <group position={[-0.05, -0.6, 0]} scale={0.88}>
      <Model pack="bomb" name="bomb" />
      <Moving
        at={[1.18, 1.74, 0]}
        move={(it, t) => {
          it.rotation.z = t * 4
          it.scale.setScalar(1 + Math.sin(t * 23) * 0.14)
        }}
      >
        <Model pack="bomb" name="spark" />
      </Moving>
      {/* Le due lame girano attorno allo stesso perno, una al contrario dell'altra. */}
      <group position={[0.62, 2.22, 0.02]} rotation={[0, 0, 1.2]} scale={0.85}>
        {[1, -1].map((side) => (
          <group key={side} position={[0, 0, side * 0.03]} rotation={[side < 0 ? Math.PI : 0, 0, 0]}>
            <Moving turn={[0, 0, -0.32]} move={(it, t) => void (it.rotation.z = -0.3 + Math.sin(t * 6) * 0.16)}>
              <Model pack="bomb" name="blade" />
            </Moving>
          </group>
        ))}
      </group>
      {BITS.map(([x, y, z, color], i) => (
        <group key={color} position={[x, y, z]} rotation={[i, i * 1.7, i * 0.6]}>
          <Model pack="bomb" name="bit" tint={color} />
        </group>
      ))}
    </group>
  </Floating>
)

/** Una granita alla fragola sotto al suo tubo, con la goccia che cade. */
const Pipes = () => (
  <Floating>
    <group position={[0.2, -0.15, 0]} scale={0.98}>
      <Model pack="granita" name="granita" />
      <Moving
        at={[0, 0.62, 0]}
        move={(it, t) => {
          const p = part(t, 0.9)
          it.position.y = 0.72 - p * p * 0.42
          it.scale.setScalar(Math.max(0.01, Math.min(1, p * 5)))
        }}
      >
        <Model pack="granita" name="drop" />
      </Moving>
    </group>
  </Floating>
)

/** Un secchiello pieno di popcorn che saltano, con il quadrante del gioco davanti. */
const Popcorn = () => (
  <Floating>
    <group position={[0, -0.35, 0]}>
      <Model pack="popcorn" name="bucket" />
      {[
        { x: -0.35, from: 0 },
        { x: 0.4, from: 0.5 },
      ].map(({ x, from }) => (
        <Moving
          key={x}
          at={[x, 1.75, 0]}
          move={(it, t) => {
            const p = part(t, 1.35, from)
            it.position.y = 1.2 + 3 * p * (1 - p)
            it.rotation.z = p * 5
          }}
        >
          <Model pack="popcorn" name="corn" />
        </Moving>
      ))}
      <group position={[0, -0.25, 1]} rotation={[0.165, 0, 0]}>
        <Model pack="popcorn" name="gauge" />
        <Moving at={[0, -0.05, 0.17]} move={(it, t) => void (it.rotation.z = Math.sin(t * 2.6) * 1.05)}>
          <Model pack="popcorn" name="needle" />
        </Moving>
      </group>
    </group>
  </Floating>
)

/** Uno scrigno aperto pieno di gettoni, con la forcina che cerca il punto giusto della serratura. */
const Chest = () => (
  <Floating>
    <group position={[0, -0.35, 0]} scale={1.05}>
      <Model pack="chest" name="chest" />
      <Moving at={[0, -0.56, 0.99]} move={(it, t) => void (it.rotation.z = Math.sin(t * 1.7) * 0.9)}>
        <Model pack="chest" name="hairpin" />
      </Moving>
    </group>
  </Floating>
)

/** Tre biglietti a ventaglio: colore, posto, e quanto sono girati. */
const FAN = [
  { color: '#5cc8ff', at: [-0.3, 0.72, -0.4], turn: 0.42 },
  { color: '#ff8fc7', at: [0, 0.16, -0.14], turn: 0.13 },
  { color: '#ffd43b', at: [0.16, -0.5, 0.14], turn: -0.16 },
] as const
const Tickets = () => (
  <Floating>
    <group position={[0, -0.15, 0]} scale={1.02}>
      {FAN.map(({ color, at: [x, y, z], turn }) => (
        <group key={color} position={[x, y, z]} rotation={[0, 0, turn]}>
          <Model pack="ticket" name="ticket" tint={color} />
        </group>
      ))}
    </group>
  </Floating>
)

/** La macchina dei premi: nove tasti con le figure, e quattro accesi di fila. */
const PrizePanel = () => (
  <Floating>
    <group position={[0, -0.12, 0]} scale={0.98}>
      <Model pack="panel" name="machine" />
    </group>
  </Floating>
)

/** Il ladro con la mascherina, il sacco in spalla e una caramella che gli scappa. */
const CandyThief = () => (
  <Floating>
    <group position={[-0.3, -0.1, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <Model pack="candythief" name="tondo" />
    </group>
    <group position={[0.92, -0.35, -0.55]} rotation={[0, 0, -0.18]} scale={0.8}>
      <Model pack="candythief" name="sack" />
    </group>
    <group position={[1.02, 1.3, 0.1]} rotation={[0, 0, 0.4]} scale={0.95}>
      <Model pack="candythief" name="candy" />
    </group>
  </Floating>
)

/** I due magneti ai lati e la pallina di ferro che scende dentro all'anello. */
const CrazyMagnets = () => (
  <Floating>
    <group position={[0, 0.25, 0]}>
      <Model pack="magnets" name="hoop" />
      <Moving
        at={[0, 0.12, 0]}
        move={(it, t) => {
          const p = part(t, 2.4, 0.45)
          it.position.set(Math.sin(p * Math.PI * 2) * 0.22, 1.35 - 2.7 * p, 0)
          it.scale.setScalar(Math.min(1, p * 8, (1 - p) * 8))
        }}
      >
        <Model pack="magnets" name="ball" />
      </Moving>
      {[-1, 1].map((side) => (
        <Moving
          key={side}
          at={[side * 1.5, 0, 0]}
          turn={[0, side > 0 ? Math.PI : 0, 0]}
          move={(it, t) => it.position.set(side * (1.5 - Math.max(0, Math.sin(t * 2.6) * side) * 0.16), 0, 0)}
        >
          <Model pack="magnets" name="magnet" />
        </Moving>
      ))}
    </group>
  </Floating>
)

/** La decappottabile che fa lo slalom fra i coni: quando un cono passa, lei è dall'altra parte. */
const SLALOM = 3.4
const OpenRoad = () => (
  <Floating sway={0.04}>
    <group position={[0, -0.8, 0]}>
      <Moving
        at={[0, 0, -0.4]}
        move={(it, t) => {
          const a = (t / SLALOM) * Math.PI * 2
          it.position.z = -0.4 * Math.cos(a)
          it.rotation.y = -0.22 * Math.sin(a)
        }}
      >
        <Model pack="road" name="car" />
      </Moving>
      {[0, 1].map((i) => (
        <Moving
          key={i}
          at={[i ? -0.5 : 1.1, 0, i ? -0.95 : 0.95]}
          move={(it, t) => {
            const p = part(t, SLALOM, i * 0.5)
            it.position.set(1.7 - 3.4 * p, 0, i ? 0.85 : -0.85)
            it.scale.setScalar(Math.min(1, p * 7, (1 - p) * 7))
          }}
        >
          <Model pack="road" name="cone" />
        </Moving>
      ))}
    </group>
  </Floating>
)

/** Il giro sta per chiudersi attorno al gettone: chi gioca corre verso casa, e un'ape vuole pungere la striscia. */
const LoopTheLoop = () => (
  <Floating sway={0.05}>
    <group rotation={[0.5, 0, 0]} position={[-0.05, -0.2, -0.3]}>
      <Model pack="conquestpreview" name="ribbon" />
      <Moving
        at={[-1.04, 0.1, 0.36]}
        turn={[0, 0.5, 0]}
        move={(it, t) => {
          it.position.y = 0.1 + Math.abs(Math.sin(t * 5)) * 0.18
          it.scale.y = 0.94 + Math.abs(Math.sin(t * 5)) * 0.1
        }}
      >
        <group scale={1.15}>
          <Model pack="conquestpreview" name="friend" />
        </group>
      </Moving>
      <Moving at={[0, 0.15, 0]} move={(it, t) => (it.rotation.y = t * 1.6)}>
        <group scale={1.35}>
          <Model pack="conquestpreview" name="coin" />
        </group>
      </Moving>
      <Moving
        at={[1.35, 0.5, -0.75]}
        turn={[0, Math.PI * 1.1, 0.2]}
        move={(it, t) => it.position.set(1.35 + Math.sin(t * 1.7) * 0.12, 0.5 + Math.sin(t * 3.1) * 0.1, -0.75)}
      >
        <Model pack="conquestpreview" name="ape" />
      </Moving>
    </group>
  </Floating>
)

/** Chi dondola appeso alla corda passa avanti e indietro nel cerchio di fuoco. */
const BigFlight = () => (
  <Floating sway={0.04}>
    <group position={[-0.12, -0.08, 0]} scale={0.8}>
      <group position={[0, 1.35, 0]}>
        <Model pack="swingpreview" name="hook" />
        <Moving move={(it, t) => (it.rotation.z = 0.62 * Math.sin(t * 1.9))}>
          <Model pack="swingpreview" name="flyer" />
        </Moving>
      </group>
      <group position={[1.12, -0.45, 0]} rotation={[0, 1, 0.12]} scale={1.05}>
        <Model pack="swingpreview" name="hoop" />
      </group>
    </group>
  </Floating>
)

const SCENES: Record<GameId, () => ReactNode> = {
  traghetto: Ferry,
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
  magneti: CrazyMagnets,
  strada: OpenRoad,
  conquista: LoopTheLoop,
  volo: BigFlight,
}

/** Un gioco senza scena sua (uno nuovo, che l'app non conosce ancora) usa quella del Traghetto. */
const isKnown = (id: string): id is GameId => Object.hasOwn(SCENES, id)

export default function GameScene({ game }: { game: string }) {
  const Scene = isKnown(game) ? SCENES[game] : Ferry
  return (
    <Canvas
      flat
      dpr={[1, 2]}
      onCreated={quickStart}
      frameloop={reducedMotion ? 'demand' : 'always'}
      camera={{ position: [0, 2.8, 6.4], fov: 37 }}
    >
      <Scene />
    </Canvas>
  )
}
