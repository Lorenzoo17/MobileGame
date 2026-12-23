import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'

type Props = {
  /** I punti che devono vedersi tutti. */
  corners: readonly (readonly [number, number, number])[]
  /** Quanto è inclinata la vista: π/2 = dritta dall'alto. */
  tilt: number
  /** Quanto spazio lasciare libero in alto e in basso, in punti. */
  top?: number
  bottom?: number
}

/** Mette la camera alla distanza giusta: la scena entra tutta, al centro dello spazio libero, su qualunque telefono. */
export function Frame({ corners, tilt, top = 0, bottom = 0 }: Props) {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !width || !height) return
    camera.aspect = width / height
    camera.clearViewOffset()
    const room = Math.max(0.2, (height - top - bottom) / height)
    for (let far = 10; far < 200; far += 0.4) {
      camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      const seen = corners.map((c) => new Vector3(...c).project(camera))
      const high = Math.max(...seen.map((p) => p.y))
      const low = Math.min(...seen.map((p) => p.y))
      if (seen.some((p) => Math.abs(p.x) > 1 || p.z > 1) || high - low > 2 * room) continue
      const middle = 1 - (2 * top) / height - room
      camera.setViewOffset(width, height, 0, ((middle - (high + low) / 2) * height) / 2, width, height)
      break
    }
  }, [camera, width, height, corners, tilt, top, bottom])
  return null
}
