import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { MAX_PARTICLES, Simulation, type SimulationConfig, type Pointer } from './simulation'

export type Settings = SimulationConfig & { renderMode: 'Sprites' | 'Planes' | 'Mixed'; spriteRatio: number; size: number; spin: number; color: string; speed: number; showBounds: boolean }
export type Commands = { reset: number; burst: number; step: number; camera: number }
export type Metrics = { fps: number; simulationMs: number; calls: number; triangles: number }

function makeTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.beginPath(); ctx.moveTo(15, 4); ctx.lineTo(83, 4); ctx.lineTo(115, 36); ctx.lineTo(115, 148)
  ctx.quadraticCurveTo(115, 156, 107, 156); ctx.lineTo(15, 156); ctx.quadraticCurveTo(7, 156, 7, 148); ctx.lineTo(7, 12); ctx.quadraticCurveTo(7, 4, 15, 4)
  ctx.fillStyle = '#fffdf9'; ctx.fill(); ctx.strokeStyle = '#cfcfc7'; ctx.lineWidth = 2; ctx.stroke()
  ctx.beginPath(); ctx.moveTo(83, 4); ctx.lineTo(83, 36); ctx.lineTo(115, 36); ctx.closePath(); ctx.fillStyle = '#d8dbd4'; ctx.fill()
  ctx.fillStyle = '#ce5136'; ctx.fillRect(18, 65, 86, 39)
  ctx.fillStyle = '#fff'; ctx.font = 'bold 27px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PDF', 61, 94)
  ctx.fillStyle = '#d4d5cf'; ctx.fillRect(24, 120, 72, 4); ctx.fillRect(24, 131, 49, 4)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function Particles({ settings: c, paused, commands, metrics }: { settings: Settings; paused: boolean; commands: Commands; metrics: React.RefObject<Metrics> }) {
  const sprites = useRef<THREE.InstancedMesh>(null!), planes = useRef<THREE.InstancedMesh>(null!)
  const sim = useMemo(() => new Simulation(), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const texture = useMemo(makeTexture, [])
  const pointer = useRef<Pointer>({ x: 0, y: 0, z: 0, active: false })
  const scratch = useMemo(() => ({ plane: new THREE.Plane(), point: new THREE.Vector3(), normal: new THREE.Vector3(), rotation: new THREE.Quaternion(), axis: new THREE.Vector3(0, 0, 1), screen: new THREE.Vector2() }), [])
  const { camera, gl, size } = useThree()
  const homeDistance = Math.max(21, 11.4 / (Math.tan(Math.PI / 8) * (size.width / size.height)))
  useEffect(() => { camera.position.set(0, 0, homeDistance); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix() }, [camera, homeDistance])
  const accumulator = useRef(0), clock = useRef({ time: 0, frames: 0, ms: 0 })
  const last = useRef({ ...commands })
  useEffect(() => { sim.reset(c.dimension); accumulator.current = 0 }, [sim, c.dimension, commands.reset])
  useEffect(() => () => texture.dispose(), [texture])
  useEffect(() => {
    sprites.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    planes.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }, [])
  useEffect(() => {
    const el = gl.domElement
    const down = (e: PointerEvent) => { if (e.button !== 0) return; pointer.current.active = true; move(e); el.setPointerCapture(e.pointerId) }
    const up = () => { pointer.current.active = false }
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); scratch.screen.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('blur', up); el.addEventListener('pointercancel', up)
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('blur', up); el.removeEventListener('pointercancel', up) }
  }, [gl, scratch])
  useFrame((state, delta) => {
    if (commands.camera !== last.current.camera) { camera.position.set(0, 0, homeDistance); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix() }
    if (commands.burst !== last.current.burst) sim.burst(c.count)
    state.raycaster.setFromCamera(scratch.screen, camera)
    camera.getWorldDirection(scratch.normal)
    scratch.plane.setFromNormalAndCoplanarPoint(scratch.normal, dummy.position.set(0, 0, 0))
    if (state.raycaster.ray.intersectPlane(scratch.plane, scratch.point)) {
      pointer.current.x = scratch.point.x; pointer.current.y = scratch.point.y; pointer.current.z = c.dimension === '2D' ? 0 : scratch.point.z
    }
    const start = performance.now()
    const singleStep = commands.step !== last.current.step
    if (singleStep) sim.step(c, pointer.current)
    if (!paused) {
      accumulator.current += Math.min(delta, .05) * c.speed
      let steps = 0
      while (accumulator.current >= 1 / 120 && steps < 8) { sim.step(c, pointer.current); accumulator.current -= 1 / 120; steps++ }
      if (steps === 8) accumulator.current = 0
    } else accumulator.current = 0
    last.current = { ...commands }
    const simulationMs = performance.now() - start
    const ns = c.renderMode === 'Sprites' ? c.count : c.renderMode === 'Planes' ? 0 : Math.round(c.count * c.spriteRatio)
    sprites.current.count = ns; planes.current.count = c.count - ns
    for (let i = 0; i < c.count; i++) {
      const k = i * 3
      dummy.position.set(sim.positions[k], sim.positions[k + 1], sim.positions[k + 2])
      const spin = Math.sin(i * 73.13) * .45 + sim.time * c.spin * (i % 2 ? 1 : -1)
      if (i < ns) { dummy.quaternion.copy(camera.quaternion); scratch.rotation.setFromAxisAngle(scratch.axis, spin * .25); dummy.quaternion.multiply(scratch.rotation) }
      else dummy.rotation.set(c.dimension === '3D' ? Math.sin(i * 4.1 + sim.time * c.spin) * .9 : 0, c.dimension === '3D' ? Math.cos(i * 2.3 + sim.time * c.spin) * .9 : 0, spin)
      const scale = c.size * (.8 + (i % 11) / 25)
      dummy.scale.set(scale * .8, scale, 1); dummy.updateMatrix()
      if (i < ns) sprites.current.setMatrixAt(i, dummy.matrix)
      else planes.current.setMatrixAt(i - ns, dummy.matrix)
    }
    sprites.current.instanceMatrix.needsUpdate = true; planes.current.instanceMatrix.needsUpdate = true
    clock.current.time += delta; clock.current.frames++; clock.current.ms += simulationMs
    if (clock.current.time >= .5) {
      metrics.current = { fps: Math.round(clock.current.frames / clock.current.time), simulationMs: clock.current.ms / clock.current.frames, calls: gl.info.render.calls, triangles: gl.info.render.triangles }
      clock.current = { time: 0, frames: 0, ms: 0 }
    }
  })
  return <>
    <instancedMesh ref={sprites} args={[undefined, undefined, MAX_PARTICLES]} frustumCulled={false} raycast={() => {}}>
      <planeGeometry /><meshBasicMaterial map={texture} color={c.color} alphaTest={.5} side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
    <instancedMesh ref={planes} args={[undefined, undefined, MAX_PARTICLES]} frustumCulled={false} raycast={() => {}}>
      <planeGeometry /><meshBasicMaterial map={texture} color={c.color} alphaTest={.5} side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  </>
}
function Bounds({ dimension }: { dimension: string }) {
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(20.3, 12.3, dimension === '2D' ? .01 : 8.3)), [dimension])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <lineSegments geometry={geometry}><lineBasicMaterial color="#b8c1b3" transparent opacity={.5}/></lineSegments>
}
export function Scene(props: { settings: Settings; paused: boolean; commands: Commands; metrics: React.RefObject<Metrics> }) {
  return <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 21], fov: 45, near: .1, far: 100 }} gl={{ antialias: true, alpha: true }} fallback={<div className="fallback">This playground needs WebGL. Try a browser with hardware acceleration enabled.</div>}>
    <Particles {...props}/>
    {props.settings.showBounds && <Bounds dimension={props.settings.dimension}/>}
    <OrbitControls key={props.commands.camera} makeDefault enablePan={false} enableRotate={props.settings.tool === 'Orbit' && props.settings.dimension === '3D'} enableZoom minDistance={9} maxDistance={65}/>
  </Canvas>
}
