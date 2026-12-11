import { useEffect, useRef, useState } from 'react'

const TAPS = 3
const WINDOW_MS = 700 // max gap between taps before the count resets

// A round button that only fires after a quick triple tap, so a stray bump
// can't trigger it. Three dots fill in as you tap; pausing resets them.
// Used for Finger Paint's Clear and back buttons.
export default function TripleTapButton({ onTripleTap, icon, label }) {
  const [taps, setTaps] = useState(0)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  function handleTap() {
    clearTimeout(timer.current)
    const n = taps + 1
    if (n >= TAPS) {
      setTaps(0)
      onTripleTap()
      return
    }
    setTaps(n)
    timer.current = setTimeout(() => setTaps(0), WINDOW_MS)
  }

  return (
    <button
      type="button"
      className={`round-btn triple-tap-btn${taps ? ' armed' : ''}`}
      onClick={handleTap}
      aria-label={label}
      title={label}
    >
      <span className="triple-tap-icon">{icon}</span>
      <span className="tap-dots" aria-hidden="true">
        {Array.from({ length: TAPS }, (_, i) => (
          <span key={i} className={`tap-dot${i < taps ? ' on' : ''}`} />
        ))}
      </span>
    </button>
  )
}
