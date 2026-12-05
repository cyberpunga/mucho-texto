import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { Leva, useControls, folder } from 'leva'
import { ArrowDown, ArrowUpRight, CircleHelp, Expand, FileText, Hand, Magnet, MoveUpRight, Pause, Play, RotateCcw, Settings2, SkipForward, Sparkles, Waves, Wind, X, Zap } from 'lucide-react'
import { Scene, type Settings, type Metrics, type Commands } from './Scene'
import './style.css'

const presets = [
  { name: 'Vortex', icon: Wind, description: 'A little organized chaos.', values: { simulation: 'Particles', gravity: 0, vortex: 7, turbulence: 1.2, drag: .65, dimension: '3D' } },
  { name: 'Fluid', icon: Waves, description: 'Stir a sea of documents.', values: { simulation: 'Fluid', gravity: 2, vortex: 0, turbulence: 1.8, drag: .8, dimension: '2D' } },
  { name: 'Gravity', icon: ArrowDown, description: 'Let the paperwork pile up.', values: { simulation: 'Particles', gravity: 7, vortex: 0, turbulence: 0, drag: .15, dimension: '3D' } },
  { name: 'Zero G', icon: Sparkles, description: 'Room for everything to drift.', values: { simulation: 'Particles', gravity: 0, vortex: 0, turbulence: 2.5, drag: .3, dimension: '3D' } },
] as const
class SceneBoundary extends Component<{children: ReactNode}, {error: boolean}> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  render() { return this.state.error ? <div className="fallback">The 3D scene could not start. Enable hardware acceleration, then <button onClick={() => location.reload()}>reload the playground</button>.</div> : this.props.children }
}
export default function App() {
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [preset, setPreset] = useState('Vortex'), [help, setHelp] = useState(false), [panel, setPanel] = useState(() => !matchMedia('(max-width: 700px)').matches)
  const [commands, setCommands] = useState<Commands>({ reset: 0, burst: 0, step: 0, camera: 0 })
  const metrics = useRef<Metrics>({ fps: 0, simulationMs: 0, calls: 0, triangles: 0 })
  const [stats, setStats] = useState(metrics.current)
  const [controls, set] = useControls(() => ({
    Rendering: folder({
      renderMode: { label: 'Render as', value: 'Mixed', options: ['Sprites', 'Planes', 'Mixed'] },
      count: { label: 'PDF count', value: 1800, min: 100, max: 6000, step: 100 },
      spriteRatio: { label: 'Sprite mix', value: .55, min: 0, max: 1, step: .05, render: get => get('Rendering.renderMode') === 'Mixed' },
      size: { label: 'Icon size', value: .3, min: .1, max: .8, step: .01 },
      spin: { label: 'Spin', value: .3, min: 0, max: 3, step: .1 },
      color: { label: 'Paper tint', value: '#ffffff' },
    }),
    Simulation: folder({
      simulation: { label: 'Solver', value: 'Particles', options: ['Particles', 'Fluid'] },
      dimension: { label: 'Dimensions', value: '3D', options: ['2D', '3D'] },
      speed: { label: 'Time scale', value: 1, min: .1, max: 2, step: .1 },
      gravity: { label: 'Gravity', value: 0, min: -10, max: 15, step: .1 },
      vortex: { label: 'Vortex', value: 7, min: -15, max: 15, step: .1 },
      turbulence: { label: 'Turbulence', value: 1.2, min: 0, max: 10, step: .1 },
      drag: { label: 'Drag', value: .65, min: 0, max: 5, step: .05 },
      collisions: { label: 'Collisions', value: true },
      bounce: { label: 'Restitution', value: .65, min: 0, max: 1, step: .05 },
    }),
    'Fluid behavior': folder({ pressure: { label: 'Pressure', value: 25, min: 0, max: 100, step: 1 }, viscosity: { label: 'Viscosity', value: 3, min: 0, max: 20, step: .1 } }, { collapsed: true }),
    Interaction: folder({
      tool: { label: 'Pointer tool', value: 'Attract', options: ['Attract', 'Repel', 'Stir', 'Orbit'] },
      pointerForce: { label: 'Force', value: 30, min: 0, max: 100, step: 1 },
      pointerRadius: { label: 'Radius', value: 4, min: .5, max: 15, step: .1 },
      showBounds: { label: 'Show bounds', value: true },
    }, { collapsed: true }),
  }))
  const settings = controls as Settings
  const command = (key: keyof Commands) => setCommands(c => ({ ...c, [key]: c[key] + 1 }))
  const choosePreset = (p: typeof presets[number]) => { set(p.values); setPreset(p.name); command('reset') }
  useEffect(() => { const id = setInterval(() => setStats({ ...metrics.current }), 600); return () => clearInterval(id) }, [])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea, button, [contenteditable]')) return
      if (e.code === 'Space') { e.preventDefault(); setPaused(p => !p) }
      if (e.key.toLowerCase() === 'r') command('reset')
      if (e.key.toLowerCase() === 'b') command('burst')
      if (e.key === 'Escape') setHelp(false)
    }
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler)
  }, [])
  return <main>
    <header className="topbar">
      <a href={import.meta.env.BASE_URL} className="brand" aria-label="Mucho Texto home"><span className="brand-icon"><FileText size={19}/></span>mucho texto<span className="edition">playground</span></a>
      <div className="header-actions"><span className="live"><i className={paused ? 'paused' : ''}/>{paused ? 'Paused' : 'Simulating'}</span><button className="icon-button" aria-label="Show instructions" aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={19}/></button><button className="icon-button panel-toggle" aria-label="Toggle controls" aria-expanded={panel} onClick={() => setPanel(!panel)}><Settings2 size={19}/></button></div>
    </header>
    <section className="workbench">
      <section className="viewport" aria-label="Interactive PDF simulation">
        <div className="scene-heading"><h1>Too much paperwork.<br/><span>Not enough gravity.</span></h1><p>Thousands of PDFs. A few laws of physics. Your move.</p></div>
        <div className="scene"><SceneBoundary><Scene settings={settings} paused={paused} commands={commands} metrics={metrics}/></SceneBoundary></div>
        <div className="viewport-label"><span className="axis-mark">{settings.dimension}</span><span>{settings.simulation === 'Fluid' ? 'Fluid-like particles' : 'Particle field'}<small>{settings.renderMode === 'Mixed' ? `${Math.round(settings.spriteRatio * 100)}% sprites / ${Math.round((1 - settings.spriteRatio) * 100)}% planes` : settings.renderMode === 'Sprites' ? 'Camera-facing quads' : 'Rotating planes'}</small></span></div>
        <div className="view-actions"><button className="icon-button" aria-label="Reset camera" title="Reset camera" onClick={() => command('camera')}><Expand size={17}/></button><div className="segmented" aria-label="Simulation dimensions">{(['2D','3D'] as const).map(d => <button key={d} aria-pressed={settings.dimension === d} className={settings.dimension === d ? 'active' : ''} onClick={() => set({ dimension: d })}>{d}</button>)}</div></div>
        <div className="interaction-hint"><MoveUpRight size={15}/>{settings.tool === 'Orbit' ? 'Drag to orbit · scroll to zoom' : `Click & drag to ${settings.tool.toLowerCase()} · scroll to zoom`}</div>
        <div className="toolbar" aria-label="Simulation tools">
          <button className="play-button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play simulation' : 'Pause simulation'} title="Play / pause · Space">{paused ? <Play size={18} fill="currentColor"/> : <Pause size={18} fill="currentColor"/>}</button>
          <button className="tool-icon" aria-label="Reset simulation" title="Reset · R" onClick={() => command('reset')}><RotateCcw size={18}/></button>
          <button className="tool-icon" aria-label="Advance one step" title="Advance one step" disabled={!paused} onClick={() => command('step')}><SkipForward size={18}/></button>
          <span className="separator"/>
          {([{ name: 'Attract', icon: Magnet }, { name: 'Repel', icon: ArrowUpRight }, { name: 'Stir', icon: Waves }, { name: 'Orbit', icon: Hand }] as const).map(t => <button key={t.name} className={`tool ${settings.tool === t.name ? 'selected' : ''}`} aria-pressed={settings.tool === t.name} onClick={() => set({ tool: t.name })} title={t.name}><t.icon size={17}/><span>{t.name}</span></button>)}
          <span className="separator"/><button className="tool burst" title="Burst · B" onClick={() => command('burst')}><Zap size={17}/><span>Burst</span></button>
        </div>
        {help && <aside className="help"><button className="icon-button close" aria-label="Close instructions" onClick={() => setHelp(false)}><X size={16}/></button><h2>Make a little mess.</h2><p>Drag in the field to apply your selected force. Try Stir in Fluid mode, or Repel in Zero G.</p><p>Choose Orbit to rotate the 3D view. Scroll or pinch to zoom. Forces act on a plane through the center of the view.</p><dl><div><dt>Play / pause</dt><dd>Space</dd></div><div><dt>Reset particles</dt><dd>R</dd></div><div><dt>Radial burst</dt><dd>B</dd></div></dl><p className="fine">Fluid is an artistic pressure and viscosity model, not a scientific fluid solver.</p></aside>}
      </section>
      <aside className={`controls-panel ${panel ? '' : 'hidden'}`}>
        <div className="panel-heading"><div><Settings2 size={17}/><h2>The controls</h2></div><span>LIVE</span></div>
        <section className="presets"><h3>Start somewhere</h3><div className="preset-grid">{presets.map(p => <button key={p.name} className={preset === p.name ? 'chosen' : ''} onClick={() => choosePreset(p)}><p.icon size={17}/>{p.name}</button>)}</div><p>{presets.find(p => p.name === preset)?.description}</p></section>
        <div className="leva-container"><Leva fill flat titleBar={false} hideCopyButton theme={{ colors: { elevation1: '#f8f9f6', elevation2: '#eef0ea', elevation3: '#e3e7dd', accent1: '#45624d', accent2: '#4c6f55', accent3: '#38563f', highlight1: '#8b948a', highlight2: '#616b60', highlight3: '#283d2e', vivid1: '#d95836' }, fonts: { mono: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif', sans: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif' }, fontSizes: { root: '12px' }, sizes: { rootWidth: '100%', controlWidth: '142px', numberInputMinWidth: '48px', rowHeight: '29px' }, space: { rowGap: '8px', md: '16px' }, radii: { xs: '3px', sm: '5px', lg: '0px' } }}/></div>
        <div className="panel-note"><FileText size={15}/><p>One tiny document.<br/>A very big distraction.</p></div>
      </aside>
    </section>
    <footer className="statusbar"><div><span className="status-dot"/><strong>{settings.count.toLocaleString()}</strong> documents<span className="footer-divider"/><span>{settings.renderMode.toLowerCase()}</span></div><div className="metrics"><span><strong>{stats.fps || '—'}</strong> fps</span><span><strong>{stats.simulationMs.toFixed(1)}</strong> ms physics</span><span><strong>{stats.calls}</strong> draw calls</span><span className="engine">R3F / instancedMesh</span></div></footer>
  </main>
}
