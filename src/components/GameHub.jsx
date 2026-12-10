const GAMES = [
  {
    key: 'crates',
    icon: '📦',
    name: 'Color Crates',
    desc: 'Match the named color and open crates for prizes',
  },
  {
    key: 'draw',
    icon: '🖍️',
    name: 'Finger Paint',
    desc: 'Draw with your finger and pick any color',
  },
]

export default function GameHub({ onPick }) {
  return (
    <div className="screen hub">
      <h1 className="hub-title">🎮 Game Room</h1>
      <p className="subtitle">Pick a game to play</p>
      <div className="hub-list">
        {GAMES.map((g) => (
          <button
            key={g.key}
            type="button"
            className={`hub-card hub-${g.key}`}
            onClick={() => onPick(g.key)}
          >
            <span className="hub-icon">{g.icon}</span>
            <span className="hub-text">
              <span className="hub-name">{g.name}</span>
              <span className="hub-desc">{g.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
