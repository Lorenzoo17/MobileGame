import { useLayoutEffect, useRef } from 'react'
import { PlaneGeometry, ShaderMaterial, Matrix4, type InstancedMesh, type Plane } from 'three'

const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

/** Una macchia d'ombra: piena in mezzo, sfumata ai bordi, viola come tutte le ombre dell'app. */
const shade = (clip?: Plane[]) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    clipping: !!clip,
    clippingPlanes: clip ?? null,
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec2 spot;
      void main() {
        spot = uv * 2.0 - 1.0;
        vec4 here = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          here = instanceMatrix * here;
        #endif
        vec4 mvPosition = modelViewMatrix * here;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      varying vec2 spot;
      void main() {
        #include <clipping_planes_fragment>
        vec2 four = spot * spot * spot * spot;
        float far = pow(four.x + four.y, 0.25);
        float dark = 1.0 - smoothstep(0.35, 1.0, far);
        gl_FragColor = vec4(0.115, 0.08, 0.27, 0.34 * dark);
      }
    `,
  })
const plain = shade()
/** Per chi tiene da sé le sue ombre, tutte in un colpo solo. */
export const [spotShape, spotPaint] = [flat, plain]
const cut = new Map<Plane[], ShaderMaterial>()
const shadeOf = (clip?: Plane[]) => {
  if (!clip) return plain
  const known = cut.get(clip) ?? shade(clip)
  cut.set(clip, known)
  return known
}

/** L'ombra a terra di chi si muove, larga e lunga così. */
export const Shadow = ({ w, d, clip }: { w: number; d: number; clip?: Plane[] }) => (
  <mesh geometry={flat} material={shadeOf(clip)} scale={[w, 1, d]} dispose={null} />
)

/** Le ombre di tante cose ferme, disegnate in un colpo solo: dove stanno e quanto sono larghe. */
export function Shadows({ spots, y }: { spots: readonly { x: number; z: number; w: number }[]; y: number }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    // Il sole viene da sinistra e davanti: l'ombra cade un po' a destra e dietro.
    spots.forEach(({ x, z, w }, i) =>
      ref.current!.setMatrixAt(i, new Matrix4().makeScale(w * 1.15, 1, w).setPosition(x + w * 0.09, y, z - w * 0.06)),
    )
    ref.current!.instanceMatrix.needsUpdate = true
  }, [spots, y])
  return <instancedMesh key={spots.length} ref={ref} args={[flat, plain, spots.length]} dispose={null} frustumCulled={false} />
}
