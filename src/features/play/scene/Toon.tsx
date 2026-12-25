import { Color, ShaderMaterial, Vector3, type ColorRepresentation, type Plane, type WebGLRenderer } from 'three'

/** Da dove viene la luce. È la stessa con cui Blender cuoce le ombre nei modelli (SUN in tools/models/kit.py). */
const SUN = new Vector3(-4, 8, 5).normalize()

const vertexShader = /* glsl */ `
  #include <clipping_planes_pars_vertex>
  attribute vec4 color;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec4 vPaint;

  void main() {
    vec4 here = vec4(position, 1.0);
    vec3 facing = normal;
    #ifdef USE_INSTANCING
      here = instanceMatrix * here;
      facing = mat3(instanceMatrix) * facing;
    #endif
    vec4 world = modelMatrix * here;
    vNormal = mat3(modelMatrix) * facing;
    vView = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - world.xyz;
    vPaint = color;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }
`

const fragmentShader = /* glsl */ `
  #include <clipping_planes_pars_fragment>
  uniform vec3 sun;
  uniform vec3 tint;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec4 vPaint;

  void main() {
    #include <clipping_planes_fragment>
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vView);
    // Dove l'alfa è zero il modello lascia scegliere la tinta all'app.
    vec3 paint = vPaint.rgb * mix(tint, vec3(1.0), vPaint.a);

    // Due toni come in un disegno, con il passaggio sfumato; le ombre vanno verso il viola, mai verso il grigio.
    float facing = dot(n, sun);
    float lit = smoothstep(-0.12, 0.42, facing);
    vec3 shade = mix(vec3(0.56, 0.5, 0.78), vec3(1.0), lit) + 0.07 * smoothstep(0.7, 1.0, facing);
    // Da sotto arriva un po' di riflesso azzurro, dal cielo un filo di luce sui bordi.
    shade += vec3(0.02, 0.09, 0.14) * max(0.0, -n.y);
    float edge = pow(1.0 - max(0.0, dot(n, v)), 3.0) * smoothstep(-0.2, 0.7, n.y);
    float shine = smoothstep(0.93, 0.985, dot(n, normalize(sun + v)));

    gl_FragColor = vec4(paint * shade + (0.22 * edge + 0.13 * shine) * mix(vec3(1.0), paint, 0.35), 1.0);
    #include <colorspace_fragment>
  }
`

/** La vernice dei modelli fatti in Blender: morbida e a due toni. Non le servono luci nella scena. */
export const toon = (tint: ColorRepresentation = '#ffffff', clip?: Plane[]) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { sun: { value: SUN }, tint: { value: new Color(tint) } },
    clipping: !!clip,
    clippingPlanes: clip ?? null,
  })

/** Fuori dallo sviluppo non si aspetta il telefono per sapere se la vernice ha errori: la scena parte prima. */
export const quickStart = ({ gl }: { gl: WebGLRenderer }) => {
  gl.debug.checkShaderErrors = import.meta.env.DEV
}

type Shelf = Map<string, ShaderMaterial>
const whole: Shelf = new Map()
const cut = new Map<Plane[], Shelf>()

/** Lo stesso colore usa sempre lo stesso materiale: con tante barche il telefono lavora meno. Oltre i piani di `clip` non si vede. */
export function toonOf(tint = '#ffffff', clip?: Plane[]) {
  const shelf = clip ? (cut.get(clip) ?? new Map<string, ShaderMaterial>()) : whole
  if (clip) cut.set(clip, shelf)
  const known = shelf.get(tint)
  if (known) return known
  const made = toon(tint, clip)
  shelf.set(tint, made)
  return made
}
