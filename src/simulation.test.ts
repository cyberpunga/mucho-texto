import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation, BOUNDS, type SimulationConfig } from './simulation'
const base: SimulationConfig = { count: 250, dimension: '3D', simulation: 'Particles', gravity: 7, vortex: 5, turbulence: 2, drag: .6, pressure: 25, viscosity: 3, bounce: .65, collisions: true, pointerForce: 30, pointerRadius: 4, tool: 'Attract' }
const pointer = { x: 1, y: 0, z: 0, active: false }
test('deterministic resets', () => { const a = new Simulation(), b = new Simulation(); a.reset('3D'); b.reset('3D'); assert.deepEqual(a.positions, b.positions) })
for (const dimension of ['2D', '3D'] as const) for (const simulation of ['Particles', 'Fluid'] as const) {
  test(`${simulation} in ${dimension} remains finite and bounded under strong forces`, () => {
    const s = new Simulation(); s.reset(dimension)
    const c = { ...base, dimension, simulation, pressure: 100, viscosity: 20, vortex: 15, gravity: 15 }
    s.burst(c.count)
    for (let frame = 0; frame < 360; frame++) s.step(c, { ...pointer, active: true })
    for (let i = 0; i < c.count * 3; i++) {
      assert.ok(Number.isFinite(s.positions[i]) && Number.isFinite(s.velocities[i]))
      assert.ok(Math.abs(s.positions[i]) <= BOUNDS[i % 3])
      if (dimension === '2D' && i % 3 === 2) assert.equal(s.positions[i], 0)
    }
  })
}
test('attraction and repulsion apply opposite forces', () => {
  for (const tool of ['Attract', 'Repel'] as const) {
    const s = new Simulation(); s.positions.fill(0)
    s.step({ ...base, count: 1, tool, gravity: 0, vortex: 0, turbulence: 0 }, { ...pointer, active: true })
    assert.ok(tool === 'Attract' ? s.velocities[0] > 0 : s.velocities[0] < 0)
  }
})
test('neighbor forces conserve momentum without external forces', () => {
  const s = new Simulation(); s.positions[0] = -.05; s.positions[3] = .05
  s.step({ ...base, count: 2, gravity: 0, vortex: 0, turbulence: 0, drag: 0 }, pointer)
  assert.ok(s.velocities[0] < 0); assert.ok(Math.abs(s.velocities[0] + s.velocities[3]) < 1e-6)
})
