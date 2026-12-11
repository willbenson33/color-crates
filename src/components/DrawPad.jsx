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
  // Zigzag mode: every finger feeds ONE shared line, so it zaps back and
  // forth between all the fingers on the screen.
  const [zigzag, setZigzag] = useState(false)
  const zigzagRef = useRef(zigzag)
  zigzagRef.current = zigzag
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

  // Touch drawing, via native touch events. Each finger in changedTouches
  // has its own stable `identifier`, so every finger gets its own line.
  // Listeners are non-passive so preventDefault also stops the phone's text
  // selection, magnifier and long-press menus. The slider and buttons are
  // outside the canvas, so they still respond normally.
  useEffect(() => {
    const canvas = canvasRef.current
    const block = (e) => e.preventDefault()
    const each = (e, fn) => {
      e.preventDefault()
      for (const t of e.changedTouches) fn(t)
    }
    const onStart = (e) => each(e, (t) => strokeFns.current.startStroke('t' + t.identifier, strokeFns.current.pointFrom(t)))
    const onMove = (e) => each(e, (t) => strokeFns.current.moveStroke('t' + t.identifier, strokeFns.current.pointFrom(t)))
    const onEnd = (e) => each(e, (t) => strokeFns.current.endStroke('t' + t.identifier))
    canvas.addEventListener('touchstart', onStart, { passive: false })
    canvas.addEventListener('touchmove', onMove, { passive: false })
    canvas.addEventListener('touchend', onEnd, { passive: false })
    canvas.addEventListener('touchcancel', onEnd, { passive: false })
    document.addEventListener('selectstart', block)
    document.addEventListener('contextmenu', block)
    return () => {
      canvas.removeEventListener('touchstart', onStart)
      canvas.removeEventListener('touchmove', onMove)
      canvas.removeEventListener('touchend', onEnd)
      canvas.removeEventListener('touchcancel', onEnd)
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
    // A zigzag line is shared by several fingers: draw each stroke once.
    for (const st of new Set(strokes.current.values())) {
      if (st.shape) drawShape(ctx, st.shape, st.start, st.last)
      else if (st.neon) neonStroke(ctx, traceLine(st.points), st.color)
    }
  }

  // ---- Stroke lifecycle, keyed by a per-finger id ----
  // Touch input uses Touch.identifier (reliably unique per finger on phones);
  // mouse and stylus use pointerId. Both feed these three functions.
  function startStroke(id, p) {
    setPickerOpen(false)
    const shape = SHAPES.find((s) => s.key === toolRef.current)

    if (shape) {
      // Shapes are one at a time: extra fingers are ignored while one is dragged.
      if (strokes.current.size > 0) return
      strokes.current.set(id, { shape, start: p, last: p })
      return
    }

    if (zigzagRef.current) {
      // Join the shared line if one is already going, and zap straight to
      // the new finger.
      const shared = [...strokes.current.values()].find((s) => s.zigzag)
      if (shared) {
        strokes.current.set(id, shared)
        moveStroke(id, p)
        return
      }
    }

    const st = { last: p, points: [p], neon: neonRef.current, color: colorRef.current, zigzag: zigzagRef.current }
    strokes.current.set(id, st)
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

  function moveStroke(id, p) {
    const st = strokes.current.get(id)
    if (!st) return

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

  function endStroke(id) {
    const st = strokes.current.get(id)
    if (!st) return
    strokes.current.delete(id)
    // A shared zigzag line is only finished when its last finger lifts.
    if (st.zigzag && [...strokes.current.values()].includes(st)) return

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

  // Mouse and stylus. Touch is handled by the native touch listeners below,
  // because some phone browsers don't give each finger its own pointerId,
  // which made two fingers zigzag into one line.
  function handlePointerDown(e) {
    if (e.pointerType === 'touch') return
    e.preventDefault()
    canvasRef.current.setPointerCapture(e.pointerId)
    startStroke('p' + e.pointerId, pointFrom(e))
  }
  function handlePointerMove(e) {
    if (e.pointerType === 'touch') return
    moveStroke('p' + e.pointerId, pointFrom(e))
  }
  function handlePointerUp(e) {
    if (e.pointerType === 'touch') return
    endStroke('p' + e.pointerId)
  }

  // Latest stroke functions, for the native touch listeners (registered once).
  const strokeFns = useRef(null)
  strokeFns.current = { startStroke, moveStroke, endStroke, pointFrom }

  function clearCanvas() {
    clearLayer(canvasRef.current)
  }

  // Clear needs a quick triple tap so a stray bump can't wipe the picture.
  // Dots on the button fill in per tap; pausing too long resets the count.
  const CLEAR_TAPS = 3
  const CLEAR_WINDOW_MS = 700 // max gap between taps
  const [clearTaps, setClearTaps] = useState(0)
  const clearTimer = useRef(null)
  useEffect(() => () => clearTimeout(clearTimer.current), [])

  function handleClearTap() {
    clearTimeout(clearTimer.current)
    const n = clearTaps + 1
    if (n >= CLEAR_TAPS) {
      clearCanvas()
      setClearTaps(0)
      return
    }
    setClearTaps(n)
    clearTimer.current = setTimeout(() => setClearTaps(0), CLEAR_WINDOW_MS)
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      <canvas ref={previewRef} className="draw-canvas draw-preview" aria-hidden="true" />

      <div className="draw-bar draw-bar-top">
        <button
          type="button"
          className={`round-btn clear-btn${clearTaps ? ' armed' : ''}`}
          onClick={handleClearTap}
          aria-label="Triple tap to clear"
          title="Triple tap to clear"
        >
          🧽
          <span className="tap-dots" aria-hidden="true">
            {Array.from({ length: CLEAR_TAPS }, (_, i) => (
              <span key={i} className={`tap-dot${i < clearTaps ? ' on' : ''}`} />
            ))}
          </span>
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
          <button
            className={`tool-btn zigzag-btn${zigzag ? ' active' : ''}`}
            onClick={() => { setZigzag((z) => !z); setPickerOpen(false) }}
            aria-label="Zigzag"
            aria-pressed={zigzag}
          >
            ⚡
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
