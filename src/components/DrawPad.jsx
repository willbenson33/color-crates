import { useEffect, useRef, useState } from 'react'
import HoldButton from './HoldButton.jsx'

const LINE_WIDTH = 8
// The shape tool is built but hidden for now. Flip to true to bring the
// shape button back.
const SHOW_SHAPES = false

// Shapes you can drag out on the canvas. `path` traces the shape inside the
// box (x, y, w, h) so it stretches to however far you drag.
const SHAPES = [
  {
    key: 'circle',
    icon: '🔵',
    path(ctx, x, y, w, h) {
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2)
    },
  },
  {
    key: 'square',
    icon: '🟦',
    path(ctx, x, y, w, h) {
      ctx.rect(x, y, w, h)
    },
  },
  {
    key: 'triangle',
    icon: '🔺',
    path(ctx, x, y, w, h) {
      ctx.moveTo(x + w / 2, y)
      ctx.lineTo(x + w, y + h)
      ctx.lineTo(x, y + h)
      ctx.closePath()
    },
  },
  {
    key: 'star',
    icon: '⭐',
    path(ctx, x, y, w, h) {
      const cx = x + w / 2
      const cy = y + h / 2
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.5 : 0.2
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const px = cx + Math.cos(a) * w * r
        const py = cy + Math.sin(a) * h * r * 1.05
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
    },
  },
  {
    key: 'heart',
    icon: '❤️',
    path(ctx, x, y, w, h) {
      const top = y + h * 0.3
      ctx.moveTo(x + w / 2, y + h)
      ctx.bezierCurveTo(x - w * 0.1, y + h * 0.6, x, y - h * 0.05, x + w / 2, top)
      ctx.bezierCurveTo(x + w, y - h * 0.05, x + w * 1.1, y + h * 0.6, x + w / 2, y + h)
      ctx.closePath()
    },
  },
]

// Map a 0–360 slider value to a color. The very ends of the slider are
// reserved for black (left) and white (right); everything between is a
// full-saturation hue sweep.
function sliderToColor(value) {
  if (value <= 4) return '#000000'
  if (value >= 356) return '#ffffff'
  const hue = ((value - 5) / 350) * 360
  return `hsl(${hue}, 90%, 55%)`
}

export default function DrawPad({ onBack }) {
  const canvasRef = useRef(null)
  // Every finger currently on the canvas, keyed by pointerId, so several
  // lines can be drawn at once. Each entry remembers its own color and mode.
  const strokes = useRef(new Map())
  const previewRef = useRef(null) // see-through layer for live previews (neon lines, shapes)
  const pendingResize = useRef(false)
  const [slider, setSlider] = useState(5)
  const [tool, setTool] = useState('line') // 'line' or a shape key
  const [shapeKey, setShapeKey] = useState('circle') // last shape picked
  const [pickerOpen, setPickerOpen] = useState(false)
  const color = sliderToColor(slider)
  const colorRef = useRef(color)
  colorRef.current = color
  const toolRef = useRef(tool)
  toolRef.current = tool
  const [neon, setNeon] = useState(false)
  const neonRef = useRef(neon)
  neonRef.current = neon
  const currentShape = SHAPES.find((s) => s.key === shapeKey)

  // Size both canvases to fill the screen (at device pixel ratio for crisp
  // lines). The drawing is copied across synchronously so nothing is redrawn
  // late, and resizes that arrive mid-stroke wait until every finger lifts.
  function resize() {
    if (strokes.current.size > 0) {
      pendingResize.current = true
      return
    }
    const canvas = canvasRef.current
    const preview = previewRef.current
    if (!canvas || !preview) return
    const rect = canvas.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(rect.width * dpr)
    const h = Math.round(rect.height * dpr)
    if (canvas.width === w && canvas.height === h) return

    let copy = null
    if (canvas.width && canvas.height) {
      copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d').drawImage(canvas, 0, 0)
    }
    for (const c of [canvas, preview]) {
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
    }
    if (copy) {
      const ctx = canvas.getContext('2d')
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(copy, 0, 0)
      ctx.restore()
    }
  }

  useEffect(() => {
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  // Phones start text selection, the magnifier and long-press menus from raw
  // touch events, which pointer-event preventDefault doesn't stop. Block them
  // natively (non-passive) on the drawing surface. The slider and buttons are
  // left alone so they still respond normally.
  useEffect(() => {
    const canvas = canvasRef.current
    const block = (e) => e.preventDefault()
    canvas.addEventListener('touchstart', block, { passive: false })
    canvas.addEventListener('touchmove', block, { passive: false })
    document.addEventListener('selectstart', block)
    document.addEventListener('contextmenu', block)
    return () => {
      canvas.removeEventListener('touchstart', block)
      canvas.removeEventListener('touchmove', block)
      document.removeEventListener('selectstart', block)
      document.removeEventListener('contextmenu', block)
    }
  }, [])

  function ctx2d() {
    return canvasRef.current.getContext('2d')
  }

  function clearLayer(c) {
    const ctx = c.getContext('2d')
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.restore()
  }

  function pointFrom(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  // Neon look: a wide colored glow, a solid colored tube, then a bright
  // white-hot core down the middle. `trace` builds the path to stroke.
  function neonStroke(ctx, trace, color = colorRef.current) {
    const dpr = window.devicePixelRatio || 1 // shadowBlur ignores the canvas scale
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color
    ctx.shadowColor = color
    ctx.beginPath()
    trace(ctx)
    ctx.lineWidth = LINE_WIDTH + 2
    ctx.shadowBlur = 24 * dpr
    ctx.stroke()
    ctx.shadowBlur = 10 * dpr
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.lineWidth = LINE_WIDTH * 0.4
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.stroke()
    ctx.restore()
  }

  function traceLine(points) {
    return (ctx) => {
      ctx.moveTo(points[0].x, points[0].y)
      if (points.length === 1) ctx.lineTo(points[0].x + 0.01, points[0].y) // a tap = a glowing dot
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
    }
  }

  // Shapes are filled normally; in neon mode they become glowing outlines.
  function drawShape(ctx, shape, a, b) {
    const trace = (c) => shape.path(c, a.x, a.y, b.x - a.x, b.y - a.y)
    if (neonRef.current) {
      neonStroke(ctx, trace)
      return
    }
    ctx.fillStyle = colorRef.current
    ctx.beginPath()
    trace(ctx)
    ctx.fill()
  }

  // Redraw the preview layer: every neon line still being drawn, plus any
  // shape being dragged out.
  function renderPreview() {
    const preview = previewRef.current
    const ctx = preview.getContext('2d')
    clearLayer(preview)
    for (const st of strokes.current.values()) {
      if (st.shape) drawShape(ctx, st.shape, st.start, st.last)
      else if (st.neon) neonStroke(ctx, traceLine(st.points), st.color)
    }
  }

  function handleDown(e) {
    e.preventDefault()
    if (pickerOpen) setPickerOpen(false)
    canvasRef.current.setPointerCapture(e.pointerId)
    const p = pointFrom(e)
    const shape = SHAPES.find((s) => s.key === toolRef.current)

    if (shape) {
      // Shapes are one at a time: extra fingers are ignored while one is dragged.
      if (strokes.current.size > 0) return
      strokes.current.set(e.pointerId, { shape, start: p, last: p })
      return
    }

    const st = { last: p, points: [p], neon: neonRef.current, color: colorRef.current }
    strokes.current.set(e.pointerId, st)
    if (st.neon) {
      // Neon lines are previewed on the top layer and committed on release,
      // so the glow is drawn once over the whole line instead of piling up.
      renderPreview()
    } else {
      // Draw a dot so a single tap leaves a mark.
      const ctx = ctx2d()
      ctx.fillStyle = st.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, LINE_WIDTH / 2, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  function handleMove(e) {
    const st = strokes.current.get(e.pointerId)
    if (!st) return
    const p = pointFrom(e)

    if (st.shape) {
      st.last = p
      renderPreview()
    } else if (st.neon) {
      st.points.push(p)
      st.last = p
      renderPreview()
    } else {
      const ctx = ctx2d()
      ctx.strokeStyle = st.color
      ctx.lineWidth = LINE_WIDTH
      ctx.beginPath()
      ctx.moveTo(st.last.x, st.last.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      st.last = p
    }
  }

  function handleUp(e) {
    const st = strokes.current.get(e.pointerId)
    if (!st) return
    strokes.current.delete(e.pointerId)

    if (st.shape) {
      const a = st.start
      const b = st.last
      if (Math.abs(b.x - a.x) < 10 && Math.abs(b.y - a.y) < 10) {
        // A tap (no real drag) stamps a medium-sized shape centered on the finger.
        drawShape(ctx2d(), st.shape, { x: a.x - 40, y: a.y - 40 }, { x: a.x + 40, y: a.y + 40 })
      } else {
        // Commit exactly one shape, where the finger let go.
        drawShape(ctx2d(), st.shape, a, b)
      }
    } else if (st.neon) {
      neonStroke(ctx2d(), traceLine(st.points), st.color)
    }
    // Other fingers may still be drawing: redraw just their previews.
    renderPreview()

    if (strokes.current.size === 0 && pendingResize.current) {
      pendingResize.current = false
      resize()
    }
  }

  function clearCanvas() {
    clearLayer(canvasRef.current)
  }

  function pickShape(key) {
    setShapeKey(key)
    setTool(key)
    setPickerOpen(false)
  }

  return (
    <div className="draw-full" onContextMenu={(e) => e.preventDefault()}>
      <canvas
        ref={canvasRef}
        className="draw-canvas"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      />
      <canvas ref={previewRef} className="draw-canvas draw-preview" aria-hidden="true" />

      <div className="draw-bar draw-bar-top">
        <button
          type="button"
          className="round-btn"
          onClick={clearCanvas}
          aria-label="Clear"
          title="Clear"
        >
          🧽
        </button>
        <HoldButton onHold={onBack} icon="↩" label="Hold to go back" />
      </div>

      <div className="draw-bar draw-bar-bottom">
        {pickerOpen && (
          <div className="shape-picker">
            {SHAPES.map((s) => (
              <button
                key={s.key}
                className={`shape-option${s.key === tool ? ' active' : ''}`}
                onClick={() => pickShape(s.key)}
                aria-label={s.key}
              >
                {s.icon}
              </button>
            ))}
          </div>
        )}

        <div className="draw-tools">
          <button
            className={`tool-btn${tool === 'line' ? ' active' : ''}`}
            onClick={() => { setTool('line'); setPickerOpen(false) }}
            aria-label="Line"
          >
            ✏️
          </button>
          {SHOW_SHAPES && (
            <button
              className={`tool-btn${tool !== 'line' ? ' active' : ''}`}
              onClick={() => { setTool(shapeKey); setPickerOpen((o) => !o) }}
              aria-label="Shapes"
            >
              {currentShape.icon}
            </button>
          )}
          <button
            className={`tool-btn neon-btn${neon ? ' active' : ''}`}
            onClick={() => { setNeon((n) => !n); setPickerOpen(false) }}
            aria-label="Neon"
            aria-pressed={neon}
          >
            ✨
          </button>
          <span className="draw-swatch" style={{ background: color }} />
          <input
            type="range"
            className="color-slider"
            min="0"
            max="360"
            value={slider}
            onChange={(e) => setSlider(Number(e.target.value))}
            aria-label="Brush color"
          />
        </div>
      </div>
    </div>
  )
}
