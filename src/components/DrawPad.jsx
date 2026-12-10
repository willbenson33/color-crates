import { useEffect, useRef, useState } from 'react'
import HoldToExit from './HoldToExit.jsx'

const LINE_WIDTH = 8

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
  const drawing = useRef(false)
  const startPoint = useRef(null)
  const lastPoint = useRef(null)
  const snapshot = useRef(null) // canvas pixels before a shape drag, for live preview
  const [slider, setSlider] = useState(5)
  const [tool, setTool] = useState('line') // 'line' or a shape key
  const [shapeKey, setShapeKey] = useState('circle') // last shape picked
  const [pickerOpen, setPickerOpen] = useState(false)
  const color = sliderToColor(slider)
  const colorRef = useRef(color)
  colorRef.current = color
  const toolRef = useRef(tool)
  toolRef.current = tool
  const currentShape = SHAPES.find((s) => s.key === shapeKey)

  // Size the canvas to fill the screen (at device pixel ratio for crisp lines).
  // Preserves the existing drawing when the size changes.
  useEffect(() => {
    const canvas = canvasRef.current
    function resize() {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const w = Math.round(rect.width * dpr)
      const h = Math.round(rect.height * dpr)
      if (canvas.width === w && canvas.height === h) return
      const saved = canvas.width && canvas.height ? canvas.toDataURL() : null
      const oldW = canvas.width / dpr
      const oldH = canvas.height / dpr
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (saved) {
        const img = new Image()
        img.onload = () => ctx.drawImage(img, 0, 0, oldW, oldH)
        img.src = saved
      }
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  function ctx2d() {
    return canvasRef.current.getContext('2d')
  }

  function pointFrom(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function drawShape(ctx, shape, a, b) {
    ctx.fillStyle = colorRef.current
    ctx.beginPath()
    shape.path(ctx, a.x, a.y, b.x - a.x, b.y - a.y)
    ctx.fill()
  }

  function handleDown(e) {
    e.preventDefault()
    setPickerOpen(false)
    canvasRef.current.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = pointFrom(e)
    startPoint.current = p
    lastPoint.current = p
    const ctx = ctx2d()

    if (toolRef.current === 'line') {
      // Draw a dot so a single tap leaves a mark.
      ctx.fillStyle = colorRef.current
      ctx.beginPath()
      ctx.arc(p.x, p.y, LINE_WIDTH / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      const c = canvasRef.current
      snapshot.current = ctx.getImageData(0, 0, c.width, c.height)
    }
  }

  function handleMove(e) {
    if (!drawing.current) return
    const p = pointFrom(e)
    const ctx = ctx2d()

    if (toolRef.current === 'line') {
      ctx.strokeStyle = colorRef.current
      ctx.lineWidth = LINE_WIDTH
      ctx.beginPath()
      ctx.moveTo(lastPoint.current.x, lastPoint.current.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
    } else {
      // Live preview: restore the pre-drag pixels, then draw the shape fresh.
      ctx.putImageData(snapshot.current, 0, 0)
      drawShape(ctx, SHAPES.find((s) => s.key === toolRef.current), startPoint.current, p)
    }
    lastPoint.current = p
  }

  function handleUp() {
    if (!drawing.current) return
    drawing.current = false
    const shape = SHAPES.find((s) => s.key === toolRef.current)
    if (shape) {
      const a = startPoint.current
      const b = lastPoint.current
      // A tap (no real drag) stamps a medium-sized shape centered on the finger.
      if (Math.abs(b.x - a.x) < 10 && Math.abs(b.y - a.y) < 10) {
        const ctx = ctx2d()
        ctx.putImageData(snapshot.current, 0, 0)
        drawShape(ctx, shape, { x: a.x - 40, y: a.y - 40 }, { x: a.x + 40, y: a.y + 40 })
      }
    }
    snapshot.current = null
    lastPoint.current = null
  }

  function clearCanvas() {
    const canvas = canvasRef.current
    const ctx = ctx2d()
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }

  function pickShape(key) {
    setShapeKey(key)
    setTool(key)
    setPickerOpen(false)
  }

  return (
    <div className="draw-full">
      <canvas
        ref={canvasRef}
        className="draw-canvas"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      />

      <div className="draw-bar draw-bar-top">
        <button className="draw-btn" onClick={clearCanvas}>🧽 Clear</button>
        <HoldToExit onExit={onBack} />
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
          <button
            className={`tool-btn${tool !== 'line' ? ' active' : ''}`}
            onClick={() => { setTool(shapeKey); setPickerOpen((o) => !o) }}
            aria-label="Shapes"
          >
            {currentShape.icon}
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
