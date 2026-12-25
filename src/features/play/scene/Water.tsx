import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { ShaderMaterial, Vector2 } from 'three'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fa scorrere il tempo dello shader; con meno animazioni l'acqua resta ferma. */
function useWater(make: () => ShaderMaterial, key: string, yawAt?: (time: number) => number) {
  const material = useMemo(make, [key])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => {
    if (reducedMotion) return
    material.uniforms.time!.value = clock.elapsedTime
    if (yawAt) material.uniforms.yaw!.value = yawAt(clock.elapsedTime)
  })
  return material
}

/** La distanza da un rettangolo ad angoli tondi: con gli angoli tondi al massimo diventa un cerchio o una capsula. */
const SHORE = /* glsl */ `
  float shore(vec2 p, vec2 size, float corner) {
    vec2 q = abs(p) - size + corner;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  }
`

type FoamProps = {
  /** Metà larghezza e metà profondità di ciò che sta nell'acqua. */
  size: readonly [number, number]
  /** Quanto sono tondi gli angoli. */
  round: number
  /** Fin dove arriva l'acqua chiara, oltre il bordo. */
  reach?: number
  /** Perché due isole vicine non abbiano la schiuma identica. */
  seed?: number
}

/** L'acqua chiara e la schiuma attorno a un'isola o a una barca. Sta stesa sul mare, trasparente. */
export function Foam({ size, round, reach = 0.15, seed = 0 }: FoamProps) {
  const [w, d] = size
  const material = useWater(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          time: { value: 0 },
          size: { value: new Vector2(w, d) },
          corner: { value: round },
          reach: { value: reach },
          seed: { value: seed },
        },
        vertexShader: /* glsl */ `
          varying vec2 spot;
          void main() {
            spot = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time, corner, reach, seed;
          uniform vec2 size;
          varying vec2 spot;
          ${SHORE}
          void main() {
            float a = atan(spot.y, spot.x);
            float wobble = sin(a * 5.0 + seed + time * 0.7) * 0.5 + sin(a * 9.0 - seed - time * 1.1) * 0.3;
            float far = shore(spot, size, corner) / reach;
            float soft = fwidth(far) + 0.02;
            float shallow = 1.0 - smoothstep(0.2, 1.0, far);
            float edge = 0.3 + 0.12 * wobble;
            float foam = 1.0 - smoothstep(edge - soft, edge + soft, far);
            // Un secondo filo di schiuma si allontana e svanisce.
            float run = fract(time * 0.22 + seed * 0.13);
            float thin = 0.07 * (1.0 - run) + 0.02;
            float line = 1.0 - smoothstep(thin, thin + soft, abs(far - (edge + run * 0.6)));
            float white = max(foam * 0.92, line * (1.0 - run) * 0.7);
            vec3 color = mix(vec3(0.16, 0.62, 0.9), vec3(0.93, 0.99, 1.0), white);
            gl_FragColor = vec4(color, max(white, shallow * 0.5));
            #include <colorspace_fragment>
          }
        `,
      }),
    `${w} ${d} ${round} ${reach} ${seed}`,
  )
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} renderOrder={-1} material={material}>
      <planeGeometry args={[(w + reach) * 2, (d + reach) * 2]} />
    </mesh>
  )
}

/** L'acqua ferma di una vasca tonda: chiazze chiare che si muovono piano e la schiuma lungo il bordo. */
export function Pool({ radius }: { radius: number }) {
  const material = useWater(
    () =>
      new ShaderMaterial({
        uniforms: { time: { value: 0 }, radius: { value: radius } },
        vertexShader: /* glsl */ `
          varying vec2 spot;
          void main() {
            spot = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time, radius;
          varying vec2 spot;
          void main() {
            float a = atan(spot.y, spot.x);
            float in_ = radius - length(spot);
            vec3 color = mix(vec3(0.03, 0.4, 0.8), vec3(0.04, 0.48, 0.88), smoothstep(-2.5, 2.5, spot.x * -0.5 - spot.y * 0.8));
            float crest = sin(spot.x * 2.9 + time * 0.7 + sin(spot.y * 2.3 - time * 0.5) * 1.5) + sin(spot.y * 3.7 - time * 0.6 + spot.x * 1.3);
            color = mix(color, vec3(0.12, 0.6, 0.95), 0.7 * smoothstep(1.2, 1.32, crest));
            // Sotto il bordo l'acqua è in ombra, dalla parte da cui viene il sole.
            float dim = (1.0 - smoothstep(0.1, 0.42, in_)) * smoothstep(-0.1, 0.9, dot(normalize(spot), normalize(vec2(-4.0, -5.0))));
            color = mix(color, vec3(0.03, 0.2, 0.55), 0.55 * dim);
            float wobble = 0.035 * sin(a * 9.0 + time * 0.8) + 0.022 * sin(a * 17.0 - time * 1.1);
            float edge = 0.1 + wobble;
            float soft = fwidth(in_) + 0.004;
            float foam = 1.0 - smoothstep(edge - soft, edge + soft, in_);
            gl_FragColor = vec4(mix(color, vec3(0.9, 0.98, 1.0), foam * 0.9), 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    `${radius}`,
  )
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <circleGeometry args={[radius, 72]} />
    </mesh>
  )
}

/** Un disco di mare con le onde e la schiuma attorno alla barca, per la miniatura del Traghetto. */
export function Sea({ radius, level, yawAt }: { radius: number; level: number; yawAt: (time: number) => number }) {
  const material = useWater(
    () =>
      new ShaderMaterial({
        uniforms: { time: { value: 0 }, yaw: { value: yawAt(0) }, radius: { value: radius } },
        vertexShader: /* glsl */ `
          uniform float time, radius;
          varying vec2 spot;
          varying vec3 facing;
          varying float deep;
          void main() {
            // La sfera schiacciata diventa una goccia di mare: sopra quasi piatta, sotto tonda.
            vec3 p = position;
            float top = smoothstep(-0.05, 0.25, p.y);
            vec2 flat_ = p.xz;
            float calm = top * (1.0 - smoothstep(0.8, 1.0, length(flat_)));
            vec2 w = flat_ * radius;
            float wave = 0.05 * sin(w.x * 2.6 + time * 1.6) + 0.04 * sin(w.y * 3.1 - time * 1.3 + w.x);
            float dx = 0.13 * cos(w.x * 2.6 + time * 1.6) + 0.04 * cos(w.y * 3.1 - time * 1.3 + w.x);
            float dz = 0.124 * cos(w.y * 3.1 - time * 1.3 + w.x);
            float height = p.y > 0.0 ? pow(p.y, 0.35) * 0.14 : p.y * 0.5;
            facing = normalize(mix(normalize(vec3(p.x, p.y * 1.6, p.z)), vec3(-dx * calm, 1.0, -dz * calm), smoothstep(0.1, 0.55, p.y)));
            spot = w;
            deep = p.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(w.x, height - 0.14 + wave * calm, w.y, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time, yaw, radius;
          varying vec2 spot;
          varying vec3 facing;
          varying float deep;
          ${SHORE}
          void main() {
            vec3 n = normalize(facing);
            float lit = smoothstep(0.35, 0.95, dot(n, normalize(vec3(-4.0, 8.0, 5.0))));
            vec3 color = mix(vec3(0.035, 0.27, 0.68), vec3(0.05, 0.5, 0.9), lit);
            // Le creste più chiare, a chiazze come in un disegno.
            float crest = sin(spot.x * 4.1 + time * 0.9 + sin(spot.y * 3.3 - time * 0.6) * 1.4) + sin(spot.y * 5.3 - time * 0.7 + spot.x * 1.7);
            color = mix(color, vec3(0.2, 0.68, 0.98), 0.65 * smoothstep(1.25, 1.4, crest) * smoothstep(0.1, 0.3, deep));
            // La schiuma gira insieme alla barca.
            float c = cos(yaw), s = sin(yaw);
            vec2 p = vec2(c * spot.x - s * spot.y, s * spot.x + c * spot.y);
            float a = atan(p.y, p.x);
            float wobble = sin(a * 5.0 + time * 1.1) * 0.03 + sin(a * 11.0 - time * 1.7) * 0.018;
            float far = shore(p, vec2(1.13, 0.56), 0.54) + wobble;
            float run = fract(time * 0.3);
            float foam = 1.0 - smoothstep(0.08, 0.1, far);
            float line = (1.0 - smoothstep(0.022, 0.04, abs(far - 0.14 - run * 0.3))) * (1.0 - run);
            color = mix(color, vec3(0.2, 0.72, 0.98), 0.6 * (1.0 - smoothstep(0.1, 0.42, far)) * step(0.0, deep));
            color = mix(color, vec3(0.94, 0.99, 1.0), max(foam, line * 0.8) * step(0.0, deep));
            gl_FragColor = vec4(color, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    `${radius}`,
    yawAt,
  )
  return (
    <mesh position={[0, level, 0]} material={material} frustumCulled={false}>
      <sphereGeometry args={[1, 56, 40]} />
    </mesh>
  )
}
