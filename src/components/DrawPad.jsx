import { useEffect, useRef, useState } from 'react'

const LINE_WIDTH = 8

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
  const lastPoint = useRef(null)
  const [slider, setSlider] = useState(5)
  const color = sliderToColor(slider)
  const colorRef = useRef(color)
  colorRef.current = color

  // Size the canvas to its on-screen box (at device pixel ratio for crisp lines).
  // Preserves the existing drawing when the size changes.
  useEffect(() => {
    const canvas = canvasRef.current
    function resize() {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const w = Math.round(rect.width * dpr)
      const h = Math.round(rect.height * dpr)
      if (canvas.width === w && canvas.height === h) return
      const snapshot = canvas.width && canvas.height ? canvas.toDataURL() : null
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (snapshot) {
        const img = new Image()
        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height)
        img.src = snapshot
      }
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  function pointFrom(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function handleDown(e) {
    e.preventDefault()
    canvasRef.current.setPointerCapture(e.pointerId)
    drawing.current = true
    const p = pointFrom(e)
    lastPoint.current = p
    // Draw a dot so a single tap leaves a mark.
    const ctx = canvasRef.current.getContext('2d')
    ctx.fillStyle = colorRef.current
    ctx.beginPath()
    ctx.arc(p.x, p.y, LINE_WIDTH / 2, 0, Math.PI * 2)
    ctx.fill()
  }

  function handleMove(e) {
    if (!drawing.current) return
    const p = pointFrom(e)
    const ctx = canvasRef.current.getContext('2d')
    ctx.strokeStyle = colorRef.current
    ctx.lineWidth = LINE_WIDTH
    ctx.beginPath()
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    lastPoint.current = p
  }

  function handleUp() {
    drawing.current = false
    lastPoint.current = null
  }

  function clearCanvas() {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }

  return (
    <div className="screen draw">
      <div className="hud">
        <button className="quit-btn" onClick={onBack}>← Games</button>
        <h2 className="draw-title">🖍️ Finger Paint</h2>
        <button className="quit-btn" onClick={clearCanvas}>🧽 Clear</button>
      </div>

      <canvas
        ref={canvasRef}
        className="draw-canvas"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onPointerLeave={handleUp}
      />

      <div className="draw-controls">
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
  )
}
