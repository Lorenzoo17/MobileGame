import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import {
  AddEquation,
  Color,
  CustomBlending,
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusDstAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three'

const AROUND = 16

/** Dietro a quello che è già disegnato: dove c'è qualcosa a meno di `reach` ma lì è ancora vuoto, ci va l'inchiostro. */
const paintOf = (ink: string) =>
  new ShaderMaterial({
    uniforms: { drawn: { value: null }, reach: { value: new Vector2() }, ink: { value: new Color().setStyle(ink, '') } },
    vertexShader: /* glsl */ `
      varying vec2 spot;
      void main() {
        spot = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D drawn;
      uniform vec2 reach;
      uniform vec3 ink;
      varying vec2 spot;
      void main() {
        float near = texture2D(drawn, spot).a;
        for (int i = 0; i < ${AROUND}; i++) {
          float a = float(i) * ${((Math.PI * 2) / AROUND).toFixed(6)};
          vec2 way = vec2(cos(a), sin(a)) * reach;
          near = max(near, max(texture2D(drawn, spot + way).a, texture2D(drawn, spot + way * 0.5).a));
        }
        gl_FragColor = vec4(ink * near, near);
      }
    `,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneMinusDstAlphaFactor,
    blendDst: OneFactor,
  })

/**
 * Il contorno scuro attorno a tutto quello che c'è nella scena, largo `width` punti. Lo disegna la scheda grafica insieme
 * ai modelli: con un filtro CSS sul canvas, su iPhone dopo un po' spariva.
 */
export function Outline({ ink = '#1d1445', width = 1.8 }: { ink?: string; width?: number }) {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const [sheet, paint, flat] = useMemo(() => {
    const paint = paintOf(ink)
    const sheet = new Mesh(new PlaneGeometry(2, 2), paint)
    sheet.frustumCulled = false
    return [sheet, paint, new OrthographicCamera()] as const
  }, [ink])
  const drawn = useMemo(() => {
    const { x, y } = gl.getDrawingBufferSize(new Vector2())
    const made = new FramebufferTexture(Math.max(1, x), Math.max(1, y))
    made.minFilter = made.magFilter = LinearFilter
    return made
    // eslint-disable-next-line react-hooks/exhaustive-deps -- le misure vere del disegno seguono queste
  }, [gl, size.width, size.height, dpr])
  useLayoutEffect(() => {
    paint.uniforms.drawn!.value = drawn
    return () => drawn.dispose()
  }, [paint, drawn])
  useLayoutEffect(
    () => () => {
      sheet.geometry.dispose()
      paint.dispose()
    },
    [sheet, paint],
  )
  // Con una priorità sopra lo zero si disegna da qui, e non più da sé.
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera)
    gl.copyFramebufferToTexture(drawn)
    const { width: w, height: h } = drawn.image
    ;(paint.uniforms.reach!.value as Vector2).set((width * dpr) / w, (width * dpr) / h)
    gl.autoClear = false
    gl.render(sheet, flat)
    gl.autoClear = true
  }, 1)
  return null
}
