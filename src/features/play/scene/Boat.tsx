import { Paint } from './Paint.tsx'

/** Prua verso +x. Qui potrà andare un modello .glb di Kenney. */
export const Boat = ({ hull = '#ff5a5f' }: { hull?: string }) => (
  <>
    <mesh position={[0, 0.1, 0]}><boxGeometry args={[2.4, 0.6, 1.1]} /><Paint color={hull} /></mesh>
    <mesh position={[0, 0.45, 0]}><boxGeometry args={[2.5, 0.12, 1.2]} /><Paint color="#ffffff" /></mesh>
    <mesh position={[-0.2, 0.85, 0]}><boxGeometry args={[1.1, 0.7, 0.8]} /><Paint color="#ffffff" /></mesh>
    <mesh position={[-0.2, 1.5, 0]}><cylinderGeometry args={[0.2, 0.2, 0.65, 12]} /><Paint color="#ffc531" /></mesh>
  </>
)
