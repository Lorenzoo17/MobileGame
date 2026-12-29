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

/** La casetta sta in bilico sul tetto, e chi gioca corre su quello che era il pavimento. */
const UpsideDown = () => (
  <Floating sway={0.05}>
    <Moving at={[0, 0.62, 0]} move={(it, t) => (it.rotation.z = Math.PI + Math.sin(t * 1.5) * 0.07)}>
      <group rotation={[0, -0.45, 0]} scale={0.82}>
        <Model pack="gravitypreview" name="house" />
      </group>
    </Moving>
    <Moving
      at={[0, 0.62, 0]}
      move={(it, t) => {
        it.position.set(Math.sin(t * 1.5) * 0.36, 0.62 + Math.abs(Math.sin(t * 6)) * 0.12, 0)
        it.rotation.y = Math.cos(t * 1.5) > 0 ? 0.35 : -0.35
      }}
    >
      <Model pack="gravitypreview" name="runner" />
    </Moving>
    {[-1, 1].map((s) => (
      <Moving key={s} at={[s * 1.12, s * 0.42 - 0.1, 0.1]} move={(it, t) => (it.rotation.y = t * 1.8 + s)}>
        <Model pack="gravitypreview" name="coin" />
      </Moving>
    ))}
  </Floating>
)

/** Sulla corda: chi cammina pende di qua e di là, con l'uccellino sull'asta. */
const Tightrope = () => (
  <Floating sway={0.03}>
    <group position={[0, -0.95, 0.1]} scale={1.14}>
      <group rotation={[0, -0.35, 0]}>
        <Model pack="tightropepreview" name="cord" />
      </group>
      <Moving move={(it, t) => (it.rotation.z = Math.sin(t * 1.4) * 0.13 + Math.sin(t * 3.1) * 0.03)}>
        <Model pack="tightropepreview" name="walker" />
      </Moving>
    </group>
  </Floating>
)

// ---------------------------------------------------------------- I giochi veloci

/** Il lampione dorme, poi si accende di colpo. */
function Reflexes() {
  const [on, setOn] = useState(reducedMotion)
  useFrame(({ clock }) => {
    if (!reducedMotion) setOn(clock.elapsedTime % 2.6 > 1.6)
  })
  return (
    <Floating sway={0.03}>
      <group position={[0, -1.3, 0]}>
        <Model pack="reactpreview" name={on ? 'on' : 'off'} />
      </group>
    </Floating>
  )
}

const SIGNS = ['piu', 'per', 'meno']
const Maths = () => (
  <Floating sway={0.03}>
    <group position={[0, -1.15, 0]}>
      <Model pack="mathspreview" name="board" />
    </group>
    {SIGNS.map((name, i) => (
      <Moving
        key={name}
        at={[(i - 1) * 0.85, 1.05, 0.2]}
        move={(it, t) => {
          it.position.y = 1.05 + Math.sin(t * 2 + i * 2) * 0.09
          it.rotation.y = Math.sin(t * 1.4 + i) * 0.5
        }}
      >
        <Model pack="mathspreview" name={name} />
      </Moving>
    ))}
  </Floating>
)

/** Il mirino gira intorno e si ferma nel mezzo. */
const Center = () => (
  <Floating>
    <group scale={1.08}>
      <Model pack="centerpreview" name="paper" />
      <Moving
        at={[0, 0, 0.3]}
        move={(it, t) => {
          const far = 0.62 * Math.max(0, 1 - part(t, 3) * 1.7)
          it.position.set(Math.cos(t * 2.4) * far, Math.sin(t * 2.4) * far, 0.3)
        }}
      >
        <Model pack="centerpreview" name="aim" />
      </Moving>
    </group>
  </Floating>
)

/** L'ultimo blocco scorre sopra la torre. */
const Blocks = () => (
  <Floating sway={0.02}>
    <group position={[0, -1.25, 0]}>
      <Model pack="stackpreview" name="tower" />
      <Moving at={[0.3, 1.8, 0]} move={(it, t) => (it.position.x = Math.sin(t * 2) * 0.62)}>
        <Model pack="stackpreview" name="block" />
      </Moving>
    </group>
  </Floating>
)

/** Il bersaglio gira, il coltello aspetta il suo momento. */
const Knives = () => (
  <Floating sway={0.03}>
    <Moving at={[0, 0.3, 0]} move={(it, t) => (it.rotation.z = t * 0.9)}>
      <Model pack="knivespreview" name="wheel" />
    </Moving>
    <Moving at={[0, -0.75, 0.1]} move={(it, t) => (it.position.y = -0.72 + Math.sin(t * 4) * 0.04)}>
      <Model pack="knivespreview" name="knife" />
    </Moving>
  </Floating>
)

/** Tre frecce, e ognuna scatta dalla sua parte. */
const WAYS = [
  { name: 'su', x: 0, y: 0.62, way: [0, 1], turn: 0 },
  { name: 'destra', x: 0.62, y: -0.42, way: [1, 0], turn: -Math.PI / 2 },
  { name: 'sinistra', x: -0.62, y: -0.42, way: [-1, 0], turn: Math.PI / 2 },
] as const
const Arrows = () => (
  <Floating sway={0.03}>
    {WAYS.map(({ name, x, y, way, turn }, i) => (
      <Moving
        key={name}
        at={[x, y, 0]}
        turn={[0, 0, turn]}
        scale={0.88}
        move={(it, t) => {
          const push = Math.max(0, Math.sin(part(t, 2.4, -i / 3) * Math.PI * 3)) * (part(t, 2.4, 1 - i / 3) < 1 / 3 ? 0.24 : 0)
          it.position.set(x + way[0] * push, y + way[1] * push, 0)
        }}
      >
        <Model pack="arrowspreview" name={name} />
      </Moving>
    ))}
  </Floating>
)

const Snake = () => (
  <Floating sway={0.04}>
    <group position={[0.05, -0.75, 0]} scale={1.05}>
      <Model pack="snakepreview" name="snake" />
      <Moving at={[0.25, 1.25, 0.35]} move={(it, t) => void ((it.position.y = 1.25 + Math.sin(t * 3) * 0.08), (it.rotation.y = t * 1.2))}>
        <Model pack="snakepreview" name="sweet" />
      </Moving>
    </group>
  </Floating>
)

/** La corda gira, e chi salta stacca i piedi quando gli passa sotto. */
const ROUND = 1.15
const Skipping = () => (
  <Floating sway={0}>
    <Moving
      at={[0, -0.95, 0]}
      move={(it, t) => (it.position.y = -0.95 + 0.42 * Math.max(0, Math.cos(part(t, ROUND) * Math.PI * 2)) ** 0.7)}
    >
      <Model pack="ropepreview" name="jumper" />
      <Moving at={[0, 0.72, 0]} move={(it, t) => (it.rotation.x = part(t, ROUND) * Math.PI * 2)}>
        <Model pack="ropepreview" name="rope" />
      </Moving>
    </Moving>
  </Floating>
)

/** La lancetta corre, poi si ferma: chissà se era il momento giusto. */
const Stopwatch = () => (
  <Floating>
    <group position={[0, -0.18, 0]} scale={1.12}>
      <Model pack="stopwatchpreview" name="watch" />
      <Moving at={[0, 0, 0.22]} move={(it, t) => (it.rotation.z = -Math.min(1, part(t, 3.4) * 1.5) * Math.PI * 2)}>
        <Model pack="stopwatchpreview" name="hand" />
      </Moving>
    </group>
  </Floating>
)

/** Uno, due, tre: ognuno sale quando tocca a lui. */
const COUNTED = [
  { name: 'uno', x: -0.72, y: -0.62 },
  { name: 'due', x: 0.02, y: 0.02 },
  { name: 'tre', x: 0.76, y: -0.5 },
]
const Numbers = () => (
  <Floating sway={0.03}>
    {COUNTED.map(({ name, x, y }, i) => (
      <Moving
        key={name}
        at={[x, y, 0]}
        move={(it, t) => {
          const now = part(t, 3, -i / 3)
          it.scale.setScalar(0.92 + (now < 1 / 3 ? 0.14 * Math.sin(now * 3 * Math.PI) : 0))
          it.position.y = y + Math.sin(t * 1.8 + i * 2) * 0.05
        }}
      >
        <Model pack="orderpreview" name={name} />
      </Moving>
    ))}
  </Floating>
)

const Painter = () => (
  <Floating>
    <group position={[0, -0.15, 0]} scale={1.05}>
      <Model pack="inkpreview" name="board" />
      <Moving
        at={[0.4, 0.42, 0.24]}
        turn={[0.35, 0, -0.5]}
        move={(it, t) => {
          it.position.x = 0.4 + Math.sin(t * 2.6) * 0.09
          it.position.y = 0.42 + Math.cos(t * 2.6) * 0.06
        }}
      >
        <Model pack="inkpreview" name="brush" />
      </Moving>
    </group>
  </Floating>
)

/** Si schiaccia, salta e torna giù al centro della ninfea. */
const Frog = () => (
  <Floating sway={0.04}>
    <group position={[0, -0.95, 0]} rotation={[0.18, -0.35, 0]} scale={1.4}>
      <Model pack="frogpreview" name="lily" />
      <Moving
        at={[0, 0.15, 0]}
        move={(it, t) => {
          const now = part(t, 2)
          const up = now > 0.4 && now < 0.85 ? Math.sin(((now - 0.4) / 0.45) * Math.PI) : 0
          const flat = now < 0.4 ? 1 - 0.22 * Math.sin((now / 0.4) * (Math.PI / 2)) : 1 + up * 0.12
          it.position.y = 0.15 + up * 0.72
          it.scale.set(2 - flat, flat, 2 - flat)
        }}
      >
        <Model pack="frogpreview" name="frog" />
      </Moving>
    </group>
  </Floating>
)

/** Tre uguali e uno che fa l'occhiolino: la lente gli passa davanti. */
const Impostor = () => (
  <Floating sway={0.03}>
    {[0, 1, 2, 3].map((i) => (
      <group key={i} position={[(i % 2) * 1.16 - 0.58, i < 2 ? 0.58 : -0.58, 0]} scale={0.54}>
        <Model pack="oddpreview" name={i === 1 ? 'odd' : 'same'} />
      </group>
    ))}
    <Moving
      at={[0.6, 0.52, 0.62]}
      move={(it, t) => {
        it.position.x = 0.6 + Math.min(0, Math.sin(t * 1.1)) * 1.05
        it.position.y = 0.52 + Math.min(0, Math.sin(t * 1.1 + 0.8)) * 0.6
      }}
    >
      <Model pack="oddpreview" name="lens" />
    </Moving>
  </Floating>
)

/** La riga si allunga e si accorcia sopra il righello. */
const Measure = () => {
  const long = (t: number) => 1.15 + Math.sin(t * 1.6) * 0.62
  return (
    <Floating>
      <group rotation={[0, 0, 0.16]} scale={1.25}>
        <group position={[0, -0.34, 0]}>
          <Model pack="measurepreview" name="ruler" />
        </group>
        <Moving at={[-1, 0.4, 0.05]} move={(it, t) => (it.scale.x = long(t))}>
          <Model pack="measurepreview" name="line" />
        </Moving>
        <group position={[-1, 0.4, 0.05]}>
          <Model pack="measurepreview" name="end" />
        </group>
        <Moving at={[0.15, 0.4, 0.05]} move={(it, t) => (it.position.x = -1 + long(t))}>
          <Model pack="measurepreview" name="end" />
        </Moving>
      </group>
    </Floating>
  )
}

/** Il vassoio dondola e il cubetto scivola di qua e di là. */
const IceCube = () => (
  <Floating sway={0.02}>
    <group position={[0, -0.18, 0]}>
      <group position={[0, -0.18, 0]} scale={1.1}>
        <Model pack="icepreview" name="glove" />
      </group>
      <Moving move={(it, t) => (it.rotation.z = Math.sin(t * 1.9) * 0.17)}>
        <group rotation={[0.16, 0, 0]}>
          <Model pack="icepreview" name="tray" />
          <Moving at={[0, 0.12, 0.1]} move={(it, t) => (it.position.x = -Math.sin(t * 1.9 - 0.9) * 0.55)}>
            <Model pack="icepreview" name="cube" />
          </Moving>
        </group>
      </Moving>
    </group>
  </Floating>
)

/** La mosca ronza e batte le ali. */
const Fly = () => (
  <Floating sway={0.04}>
    <Moving
      at={[0, 0, 0]}
      scale={1.4}
      move={(it, t) => {
        it.position.set(Math.sin(t * 2.3) * 0.16, Math.sin(t * 3.7) * 0.1, 0)
        it.rotation.set(0.45, -0.45 + Math.sin(t * 1.7) * 0.25, 0)
      }}
    >
      <Model pack="flypreview" name="fly" />
      {[1, -1].map((s) => (
        <group key={s} position={[s * 0.14, 0.24, 0]} scale={[s, 1, 1]}>
          <Moving move={(it, t) => (it.rotation.z = 0.35 + Math.sin(t * 34) * 0.32)}>
            <Model pack="flypreview" name="wing" />
          </Moving>
        </group>
      ))}
    </Moving>
  </Floating>
)

/** Le caramelle intorno al punto di domanda: appaiono e spariscono. */
const RING = Array.from({ length: 8 }, (_, i) => ({ a: (i * Math.PI) / 4 + 0.3, far: 1.02 + (i % 2) * 0.18 }))
const Guess = () => (
  <Floating>
    <group position={[0, -0.32, 0]} scale={0.92}>
      <Model pack="howmanypreview" name="question" />
    </group>
    <Moving move={(it, t) => it.scale.setScalar(Math.min(1, Math.max(0.001, Math.sin(part(t, 3.4) * Math.PI) * 2.4)))}>
      {RING.map(({ a, far }, i) => (
        <group key={i} position={[Math.cos(a) * far, Math.sin(a) * far, (i % 3) * 0.12 - 0.1]} rotation={[0, 0, a]} scale={0.8}>
          <Model pack="howmanypreview" name="sweet" />
        </group>
      ))}
    </Moving>
  </Floating>
)

/** Rosso, azzurro, rosso, azzurro: e il palloncino è lì lì per scoppiare. */
const Inflate = () => (
  <Floating sway={0.02}>
    <Moving at={[0, -0.7, -0.1]} move={(it, t) => it.scale.setScalar(0.8 + 0.28 * part(t, 2.8) + Math.sin(t * 14) * 0.008)}>
      <Model pack="inflatepreview" name="balloon" />
    </Moving>
    {(['left', 'right'] as const).map((name, i) => (
      <group key={name} position={[i ? 0.66 : -0.66, -1.16, 0.35]} rotation={[0.25, 0, 0]}>
        <Model pack="inflatepreview" name="base" />
        <Moving
          at={[0, 0.14, 0]}
          move={(it, t) => (it.position.y = 0.14 - 0.12 * Math.max(0, Math.sin(t * ((Math.PI * 2) / 0.7) + i * Math.PI)))}
        >
          <Model pack="inflatepreview" name={name} />
        </Moving>
      </group>
    ))}
  </Floating>
)

/** Il magnete cambia colore: la scintilla blu prima vola via, poi si lascia prendere. */
function Polarity() {
  const [blue, setBlue] = useState(reducedMotion)
  return (
    <Floating sway={0.02}>
      <Moving
        at={[0, -0.42, 0]}
        move={(it, t) => {
          const now = part(t, 3) > 0.5
          if (now !== blue) setBlue(now)
          it.scale.setScalar(1 + 0.12 * Math.max(0, 1 - part(t, 1.5) * 6))
        }}
      >
        <Model pack="sparkspreview" name={blue ? 'blu' : 'rosso'} />
      </Moving>
      <Moving
        at={[0, 0.95, 0]}
        move={(it, t) => {
          const p = part(t, 3)
          const fall = part(t, 1.5)
          // Prima metà: ha le spine e il magnete rosso la respinge; seconda metà: è buona e la prende.
          if (p < 0.5)
            it.position.set(fall < 0.5 ? 0 : (fall - 0.5) * 3.4, fall < 0.5 ? 1.55 - fall * 1.5 : 0.8 + Math.sin((fall - 0.5) * 5) * 0.5, 0)
          else it.position.set(0, 1.55 - fall * fall * 1.7, 0)
          it.rotation.z = p < 0.5 ? -fall * 5 : 0
          it.scale.setScalar(Math.min(1, fall * 8, (1 - fall) * 7))
        }}
      >
        <Model pack="sparkspreview" name={blue ? 'buona' : 'spine'} />
      </Moving>
    </Floating>
  )
}

/** Una gallina esce sulla porta, ci ripensa e rientra. */
const HenHouse = () => (
  <Floating sway={0.02}>
    <group position={[-0.1, -0.95, -0.2]}>
      <Model pack="cooppreview" name="coop" />
    </group>
    <Moving
      at={[0.35, -0.95, 0.95]}
      scale={0.8}
      move={(it, t) => {
        const out = Math.min(1, Math.max(0, 0.5 + Math.sin(t * 1.3) * 0.9))
        const step = Math.abs(Math.sin(t * 9)) * (out > 0.01 && out < 0.99 ? 0.05 : 0)
        it.position.set(-0.1 + out * 0.42, -0.95 + step, 0.18 + out * 0.82)
        it.rotation.y = Math.cos(t * 1.3) > 0 ? 0.35 : out > 0.98 ? 0.35 : Math.PI + 0.35
        it.scale.setScalar(0.62 + out * 0.18)
      }}
    >
      <Model pack="cooppreview" name="hen" />
    </Moving>
  </Floating>
)

/** Il pennello gira sul cerchio, senza mai staccarsi. */
const PerfectCircle = () => (
  <Floating sway={0.02}>
    <Model pack="circlepreview" name="hoop" />
    <Moving
      at={[0.65, 0.65, 0.12]}
      turn={[0.35, 0, -0.5]}
      move={(it, t) => it.position.set(Math.cos(t * 1.8) * 0.92, Math.sin(t * 1.8) * 0.92, 0.12)}
    >
      <group scale={0.8}>
        <Model pack="circlepreview" name="brush" />
      </group>
    </Moving>
  </Floating>
)

/** Tre lampadine: appena una si addormenta, un'altra si sveglia. */
const BULBS = ['gialla', 'rosa', 'azzurra'] as const
function LightsOut() {
  const [dark, setDark] = useState(1)
  return (
    <Floating sway={0.02}>
      {BULBS.map((name, i) => (
        <Moving
          key={name}
          at={[(i - 1) * 0.98, i === 1 ? -0.5 : -0.95, i === 1 ? -0.25 : 0.2]}
          move={(it, t) => {
            const now = Math.floor(t / 1.1) % 3
            if (i === 0 && now !== dark) setDark(now)
            const fresh = Math.max(0, 1 - part(t, 1.1) * 5)
            it.scale.setScalar(0.98 + (now === i || (now + 2) % 3 === i ? 0.09 * fresh : 0))
          }}
        >
          <Model pack="bulbspreview" name={dark === i ? 'spenta' : name} />
        </Moving>
      ))}
    </Floating>
  )
}

/** Un uovo dopo l'altro nel cestino, che gli corre sotto. */
const FlyingEggs = () => (
  <Floating sway={0.02}>
    <Moving
      at={[0, -1.05, 0]}
      move={(it, t) => {
        it.position.x = Math.sin(t * 1.5) * 0.4
        it.position.y = -1.05 - 0.07 * Math.max(0, 1 - part(t, 1.4) * 6)
      }}
    >
      <group scale={1.25}>
        <Model pack="eggspreview" name="basket" />
      </group>
    </Moving>
    {(['bianco', 'oro'] as const).map((name, i) => (
      <Moving
        key={name}
        at={[i ? 0.35 : -0.3, i ? 1.15 : 0.5, 0.1]}
        move={(it, t) => {
          const p = part(t, 2.8, i * 0.5)
          // Cade dove il cestino sarà quando arriva.
          const lands = t + (1 - p) * 2.8
          it.position.set(Math.sin(lands * 1.5) * 0.4, 1.75 - p * p * 2, 0.1)
          it.rotation.z = Math.sin(p * 7) * 0.4
          it.scale.setScalar(Math.min(1.15, p * 9, (1 - p) * 24))
        }}
      >
        <Model pack="eggspreview" name={name} />
      </Moving>
    ))}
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
  gravita: UpsideDown,
  equilibrio: Tightrope,
  riflessi: Reflexes,
  conti: Maths,
  centro: Center,
  blocchi: Blocks,
  coltelli: Knives,
  frecce: Arrows,
  serpente: Snake,
  corda: Skipping,
  cronometro: Stopwatch,
  palloncini: Numbers,
  colori: Painter,
  rana: Frog,
  intruso: Impostor,
  misura: Measure,
  ghiaccio: IceCube,
  mosca: Fly,
  quanti: Guess,
  gonfia: Inflate,
  polarita: Polarity,
  pollaio: HenHouse,
  cerchio: PerfectCircle,
  lampadine: LightsOut,
  uova: FlyingEggs,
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
