// Static boot mark shown before React paints and while lazy routes load.
// System fonts only — no webfont swap. Matches the landing canvas (#08080A).
export default function BootScreen({ label = null }) {
  return (
    <div
      data-testid="duomian-boot"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#08080A',
        color: '#D4A84B',
        fontFamily: 'system-ui, "Songti SC", "STSong", "SimSun", serif',
      }}
    >
      <div style={{ fontSize: 48, fontWeight: 700, letterSpacing: '0.12em', lineHeight: 1 }}>多面</div>
      <div
        style={{
          marginTop: 10,
          fontSize: 12,
          letterSpacing: '0.28em',
          color: '#908880',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        DUŌMIÀN
      </div>
      {label ? (
        <div style={{ marginTop: 18, fontSize: 13, color: '#908880', fontFamily: 'system-ui, sans-serif' }}>
          {label}
        </div>
      ) : null}
    </div>
  );
}
