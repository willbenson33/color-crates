import { useState } from 'react'

const HOLD_SECONDS = 3
const R = 26
const CIRC = 2 * Math.PI * R

// A back arrow that only fires after being held for HOLD_SECONDS. A ring
// fills around it while you hold; letting go early cancels and resets it.
export default function HoldToExit({ onExit, label = 'Hold to go back' }) {
  const [holding, setHolding] = useState(false)

  function start(e) {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setHolding(true)
  }
  function cancel() {
    setHolding(false)
  }

  return (
    <button
      type="button"
      className={`hold-exit${holding ? ' holding' : ''}`}
      aria-label={label}
      title={label}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg className="hold-ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle className="hold-ring-track" cx="30" cy="30" r={R} />
        <circle
          className="hold-ring-fill"
          cx="30"
          cy="30"
          r={R}
          style={{
            strokeDasharray: CIRC,
            strokeDashoffset: holding ? 0 : CIRC,
            transition: holding ? `stroke-dashoffset ${HOLD_SECONDS}s linear` : 'stroke-dashoffset 0.2s ease-out',
          }}
          onTransitionEnd={() => { if (holding) onExit() }}
        />
      </svg>
      <span className="hold-arrow">↩</span>
    </button>
  )
}
