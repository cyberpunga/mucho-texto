export const MAX_PARTICLES = 6000
export const BOUNDS = [10, 6, 4] as const
export type SimulationConfig = {
  count: number; dimension: '2D' | '3D'; simulation: 'Particles' | 'Fluid';
  gravity: number; vortex: number; turbulence: number; drag: number;
  pressure: number; viscosity: number; bounce: number; collisions: boolean;
  pointerForce: number; pointerRadius: number; tool: 'Attract' | 'Repel' | 'Stir' | 'Orbit';
}
export type Pointer = { x: number; y: number; z: number; active: boolean }
const CELL = 0.85, NX = 26, NY = 17, NZ = 12
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Fixed-step CPU particles. Fluid is an artistic SPH-style pressure/viscosity model. */
export class Simulation {
  positions = new Float32Array(MAX_PARTICLES * 3)
  velocities = new Float32Array(MAX_PARTICLES * 3)
  densities = new Float32Array(MAX_PARTICLES)
  heads = new Int32Array(NX * NY * NZ)
  next = new Int32Array(MAX_PARTICLES)
  time = 0
  seed = 42
  random() { this.seed = (1664525 * this.seed + 1013904223) >>> 0; return this.seed / 4294967296 }
  reset(dimension: '2D' | '3D', seed = 42) {
    this.seed = seed; this.time = 0; this.velocities.fill(0)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const a = this.random() * Math.PI * 2, r = Math.sqrt(this.random()) * 5.2
      this.positions[i * 3] = Math.cos(a) * r * 1.55
      this.positions[i * 3 + 1] = Math.sin(a) * r * .83
      this.positions[i * 3 + 2] = dimension === '3D' ? (this.random() - .5) * 6 : 0
      this.velocities[i * 3] = -Math.sin(a) * .5
      this.velocities[i * 3 + 1] = Math.cos(a) * .5
    }
  }
  cell(x: number, y: number, z: number) {
    return [clamp(Math.floor((x + 10.5) / CELL), 0, NX - 1), clamp(Math.floor((y + 6.5) / CELL), 0, NY - 1), clamp(Math.floor((z + 4.5) / CELL), 0, NZ - 1)]
  }
  buildGrid(count: number) {
    this.heads.fill(-1)
    for (let i = 0; i < count; i++) {
      const k = i * 3, [x, y, z] = this.cell(this.positions[k], this.positions[k + 1], this.positions[k + 2])
      const h = x + NX * (y + NY * z)
      this.next[i] = this.heads[h]; this.heads[h] = i
    }
  }
  burst(count: number) {
    for (let i = 0; i < count; i++) {
      const k = i * 3, p = this.positions, v = this.velocities
      const d = Math.hypot(p[k], p[k + 1], p[k + 2]) || 1
      for (let a = 0; a < 3; a++) v[k + a] += p[k + a] / d * 12
    }
  }
  step(c: SimulationConfig, pointer: Pointer, dt = 1 / 120) {
    this.time += dt
    const p = this.positions, v = this.velocities, n = c.count, fluid = c.simulation === 'Fluid'
    // A linked-cell grid bounds neighbor search to nearby particles, avoiding all-pairs work.
    if (fluid || c.collisions) {
      this.buildGrid(n)
      this.densities.fill(1, 0, n)
      this.pairs(n, (i, j, _dx, _dy, _dz, distance) => {
        const q = 1 - distance / CELL
        this.densities[i] += q * q; this.densities[j] += q * q
      })
      this.pairs(n, (i, j, dx, dy, dz, distance) => {
        const q = 1 - distance / CELL, a = i * 3, b = j * 3
        const density = this.densities[i] + this.densities[j]
        const pressure = fluid ? c.pressure * Math.max(0, density - 5) * q / density : 0
        const collision = c.collisions ? Math.max(0, .23 - distance) * 65 : 0
        const force = Math.min(100, pressure + collision) * dt / Math.max(distance, .001)
        const viscosity = fluid ? Math.min(.2, c.viscosity * q * dt) : 0
        const fx = dx * force + (v[b] - v[a]) * viscosity
        const fy = dy * force + (v[b + 1] - v[a + 1]) * viscosity
        const fz = dz * force + (v[b + 2] - v[a + 2]) * viscosity
        v[a] += fx; v[b] -= fx; v[a + 1] += fy; v[b + 1] -= fy; v[a + 2] += fz; v[b + 2] -= fz
      })
    }
    const damping = Math.exp(-c.drag * dt)
    for (let i = 0; i < n; i++) {
      const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2], r = Math.hypot(x, y) + 1
      let fx = -y / r * c.vortex - x * Math.abs(c.vortex) * .025
      let fy = x / r * c.vortex - y * Math.abs(c.vortex) * .025 - c.gravity
      let fz = 0
      fx += Math.sin(y * .7 + this.time) * Math.cos(z * .4) * c.turbulence
      fy += Math.sin(z * .8 + this.time * .7 + x * .4) * c.turbulence
      fz += Math.cos(x * .5 + this.time * .8) * Math.sin(y * .5) * c.turbulence
      if (pointer.active && c.tool !== 'Orbit') {
        const dx = pointer.x - x, dy = pointer.y - y, dz = pointer.z - z
        const d = Math.hypot(dx, dy, dz), falloff = Math.max(0, 1 - d / c.pointerRadius)
        const strength = c.pointerForce * falloff / Math.max(.2, d)
        const sign = c.tool === 'Repel' ? -1 : 1
        fx += (c.tool === 'Stir' ? -dy : dx * sign) * strength
        fy += (c.tool === 'Stir' ? dx : dy * sign) * strength
        fz += dz * sign * strength
      }
      v[k] = clamp((v[k] + fx * dt) * damping, -24, 24)
      v[k + 1] = clamp((v[k + 1] + fy * dt) * damping, -24, 24)
      v[k + 2] = c.dimension === '2D' ? 0 : clamp((v[k + 2] + fz * dt) * damping, -24, 24)
      for (let a = 0; a < 3; a++) {
        p[k + a] += v[k + a] * dt
        const bound = BOUNDS[a] - .15
        if (Math.abs(p[k + a]) > bound) { p[k + a] = clamp(p[k + a], -bound, bound); v[k + a] *= -c.bounce }
      }
      if (c.dimension === '2D') p[k + 2] = 0
    }
  }
  pairs(count: number, visit: (i: number, j: number, dx: number, dy: number, dz: number, d: number) => void) {
    const p = this.positions
    for (let i = 0; i < count; i++) {
      const k = i * 3, [cx, cy, cz] = this.cell(p[k], p[k + 1], p[k + 2])
      for (let z = Math.max(0, cz - 1); z <= Math.min(NZ - 1, cz + 1); z++)
        for (let y = Math.max(0, cy - 1); y <= Math.min(NY - 1, cy + 1); y++)
          for (let x = Math.max(0, cx - 1); x <= Math.min(NX - 1, cx + 1); x++) {
            let j = this.heads[x + NX * (y + NY * z)]
            while (j !== -1) {
              if (j > i) {
                const b = j * 3, dx = p[k] - p[b], dy = p[k + 1] - p[b + 1], dz = p[k + 2] - p[b + 2]
                const d2 = dx * dx + dy * dy + dz * dz
                if (d2 < CELL * CELL) visit(i, j, dx, dy, dz, Math.sqrt(d2))
              }
              j = this.next[j]
            }
          }
    }
  }
}
