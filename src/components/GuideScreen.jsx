/* ─── GuideScreen — app reference guide ─── */

/* ─── palette (matches app theme) ─── */
const C = {
  bg:         '#120d07',
  surface:    '#1e1510',
  border:     '#3a2a1a',
  borderFaint:'#2a1e12',
  gold:       '#c8a050',
  goldLight:  '#e8c868',
  amber:      '#f59e0b',
  text:       '#b0a080',
  textDim:    '#6a5a48',
  textBright: '#d4b87a',
  red:        '#f87171',
  orange:     '#fb923c',
  green:      '#4ade80',
  blue:       '#60a5fa',
  purple:     '#a78bfa',
  teal:       '#2dd4bf',
  pink:       '#f472b6',
};

/* ─── tiny helpers ─── */
const SectionTitle = ({ title, color = C.gold }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
    <h2 style={{
      fontFamily: 'Cormorant Garamond, serif',
      fontSize: '11px',
      fontWeight: '700',
      letterSpacing: '0.18em',
      textTransform: 'uppercase',
      color,
      margin: 0,
    }}>
      {title}
    </h2>
    <div style={{ flex: 1, height: '1px', background: `${color}25` }} />
  </div>
);

const Card = ({ children, style }) => (
  <div style={{
    background: C.surface,
    border: `1px solid ${C.border}`,
    borderRadius: '14px',
    padding: '16px',
    marginBottom: '12px',
    ...style,
  }}>
    {children}
  </div>
);

const DrillRow = ({ icon, name, desc, color }) => (
  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
    <span style={{ fontSize: '16px', lineHeight: 1, marginTop: '1px', flexShrink: 0 }}>{icon}</span>
    <div>
      <span style={{ fontSize: '13px', fontWeight: '600', color: color || C.textBright, display: 'block', marginBottom: '2px' }}>{name}</span>
      <span style={{ fontSize: '12px', lineHeight: '1.5', color: C.text }}>{desc}</span>
    </div>
  </div>
);

const RatingBadge = ({ label, color, desc }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
    <div style={{
      minWidth: '68px',
      padding: '5px 10px',
      borderRadius: '8px',
      background: `${color}14`,
      border: `1px solid ${color}35`,
      textAlign: 'center',
    }}>
      <span style={{ fontSize: '13px', fontWeight: '700', color }}>{label}</span>
    </div>
    <span style={{ fontSize: '12px', lineHeight: '1.45', color: C.text, flex: 1 }}>{desc}</span>
  </div>
);

const SkillPill = ({ label, color }) => (
  <span style={{
    display: 'inline-block',
    fontSize: '11px',
    fontWeight: '600',
    padding: '4px 10px',
    borderRadius: '20px',
    background: `${color}14`,
    border: `1px solid ${color}35`,
    color,
    margin: '3px 4px 3px 0',
  }}>
    {label}
  </span>
);

const ModePill = ({ icon, label, color }) => (
  <div style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    padding: '12px 16px',
    borderRadius: '12px',
    background: `${color}0e`,
    border: `1px solid ${color}30`,
    flex: 1,
  }}>
    <span style={{ fontSize: '22px', lineHeight: 1 }}>{icon}</span>
    <span style={{
      fontFamily: 'Cormorant Garamond, serif',
      fontSize: '10px',
      fontWeight: '700',
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color,
    }}>
      {label}
    </span>
  </div>
);

/* ═══════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════ */
export default function GuideScreen({ onClose }) {
  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      zIndex: 50,
      display: 'flex',
      flexDirection: 'column',
      background: C.bg,
    }}>

      {/* ── Fixed header ── */}
      <div style={{
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 20px',
        background: 'rgba(18,13,7,0.97)',
        borderBottom: `1px solid ${C.border}`,
        backdropFilter: 'blur(8px)',
        zIndex: 10,
      }}>
        <div>
          <h1 style={{
            fontFamily: 'Cormorant Garamond, serif',
            fontSize: '15px',
            fontWeight: '700',
            letterSpacing: '0.12em',
            color: C.goldLight,
            margin: 0,
          }}>
            Guide
          </h1>
          <p style={{ fontSize: '10px', letterSpacing: '0.1em', color: C.textDim, margin: 0 }}>
            HanziSamurai
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(58,42,26,0.6)',
            border: `1px solid ${C.border}`,
            color: C.textDim,
            cursor: 'pointer',
            fontSize: '13px',
          }}
          onMouseEnter={e => { e.currentTarget.style.color = C.gold; e.currentTarget.style.borderColor = `${C.gold}60`; }}
          onMouseLeave={e => { e.currentTarget.style.color = C.textDim; e.currentTarget.style.borderColor = C.border; }}
        >
          ✕
        </button>
      </div>

      {/* ── Scrollable body ── */}
      <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <div style={{ padding: '24px 16px 96px', maxWidth: '560px', margin: '0 auto' }}>

          {/* ══════════════════════════════════════════
              §1  HERO
          ══════════════════════════════════════════ */}
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <div style={{ fontSize: '36px', marginBottom: '10px' }}>⚔️</div>
            <h2 style={{
              fontFamily: 'Cormorant Garamond, serif',
              fontSize: '20px',
              fontWeight: '700',
              color: C.goldLight,
              marginBottom: '8px',
            }}>
              HanziSamurai
            </h2>
            <p style={{ fontSize: '13px', lineHeight: '1.65', color: C.text, maxWidth: '340px', margin: '0 auto 20px' }}>
              A Chinese vocabulary trainer built on <span style={{ color: C.gold }}>spaced repetition</span>. Every word is tracked across six skills, each on its own study schedule.
            </p>

            {/* Mode pills */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <ModePill icon="🔮" label="Study"  color={C.purple} />
              <ModePill icon="📝" label="Sentence Builder" color={C.orange} />
              <ModePill icon="🧠" label="Mind Map"  color={C.teal} />
            </div>
          </div>

          {/* ══════════════════════════════════════════
              §2  VISIONS
          ══════════════════════════════════════════ */}
          <SectionTitle title="Study" color={C.purple} />

          <p style={{ fontSize: '13px', lineHeight: '1.6', color: C.text, marginBottom: '12px' }}>
            The core study mode. Before each session you see a roadmap of drill types — then work through them one card at a time. Unlocks after 15 words.
          </p>

          <Card>
            <p style={{ fontSize: '10px', fontWeight: '700', letterSpacing: '0.14em', textTransform: 'uppercase', color: C.textDim, marginBottom: '12px' }}>
              Drill types
            </p>
            <DrillRow icon="📖" name="Recall"       color={C.amber}   desc="English → Hanzi + Pinyin. Forces active production from memory." />
            <DrillRow icon="👁️" name="Read"        color={C.purple}  desc="Hanzi → pick the correct meaning. Closest to real-world reading." />
            <DrillRow icon="🎧" name="Listen"      color={C.teal}    desc="Audio only → identify the word. Trains your ear without visual cues." />
            <DrillRow icon="✍️" name="Write"       color={C.green}   desc="Trace strokes in order. Accuracy and sequence both matter." />
            <DrillRow icon="🎵" name="Pronounce"   color={C.pink}    desc="Tone and pronunciation drills. Compare sound-alike pairs." />
            <div style={{ marginTop: '6px', paddingTop: '10px', borderTop: `1px solid ${C.borderFaint}` }}>
              <p style={{ fontSize: '11px', color: C.textDim, marginBottom: '6px' }}>
                + bonus drills that unlock as your vocabulary grows:
              </p>
              <div>
                <SkillPill label="Fill the Gap"     color={C.blue} />
                <SkillPill label="Char Breakdown"   color={C.purple} />
                <SkillPill label="Measure Words"    color={C.orange} />
                <SkillPill label="Antonyms"         color={C.red} />
                <SkillPill label="Spot Difference"  color={C.amber} />
                <SkillPill label="Radicals"         color={C.gold} />
                <SkillPill label="In Context"       color={C.teal} />
                <SkillPill label="Grammar"          color={C.green} />
              </div>
            </div>
          </Card>

          <Card>
            <p style={{ fontSize: '10px', fontWeight: '700', letterSpacing: '0.14em', textTransform: 'uppercase', color: C.textDim, marginBottom: '12px' }}>
              Rating your answer
            </p>
            <RatingBadge label="Forgot"  color={C.red}    desc="Card resets — you'll see it again shortly." />
            <RatingBadge label="Barely"  color={C.orange} desc="Interval shortens; comes back sooner than usual." />
            <RatingBadge label="Got it"  color={C.green}  desc="Standard progression — interval multiplied by ease factor." />
            <RatingBadge label="Obvious" color={C.blue}   desc="Ease factor increases, next interval stretches further." />
          </Card>

          {/* ══════════════════════════════════════════
              §3  SENTENCE BUILDER
          ══════════════════════════════════════════ */}
          <div style={{ marginTop: '24px' }}>
            <SectionTitle title="Sentence Builder" color={C.orange} />
            <p style={{ fontSize: '13px', lineHeight: '1.6', color: C.text, marginBottom: '12px' }}>
              Sentence-level practice using words you've already learned. Choose a difficulty level, then work through sentence-building and grammar drills in context.
            </p>
            <Card>
              <DrillRow icon="📝" name="Fill the Gap"      color={C.orange} desc="A sentence with one word missing — recall or pick it." />
              <DrillRow icon="🀄" name="Word Order"         color={C.orange} desc="Arrange tiles into a correct Chinese sentence." />
              <DrillRow icon="🔄" name="Translation"       color={C.orange} desc="Match the Chinese sentence to the right English meaning." />
              <DrillRow icon="🔍" name="Spot & Transform"  color={C.orange} desc="Find the error or rewrite the sentence by changing a pattern." />
            </Card>
          </div>

          {/* ══════════════════════════════════════════
              §4  MIND MAP
          ══════════════════════════════════════════ */}
          <div style={{ marginTop: '24px' }}>
            <SectionTitle title="Mind Map" color={C.teal} />
            <p style={{ fontSize: '13px', lineHeight: '1.6', color: C.text, marginBottom: '12px' }}>
              Every word you've encountered — with HSK tier, mastery per skill, and native audio. Tap any word to see example sentences and pinyin.
            </p>
            <Card>
              <p style={{ fontSize: '12px', lineHeight: '1.55', color: C.text, marginBottom: '10px' }}>
                The <span style={{ color: C.teal, fontWeight: '600' }}>Track</span> tab shows a radar chart across your six skills:
              </p>
              <div style={{ marginBottom: '4px' }}>
                <SkillPill label="Recall"      color={C.amber} />
                <SkillPill label="Read"        color={C.purple} />
                <SkillPill label="Listen"      color={C.teal} />
                <SkillPill label="Use"         color={C.orange} />
                <SkillPill label="Pronounce"   color={C.pink} />
                <SkillPill label="Write"       color={C.green} />
              </div>
              <p style={{ fontSize: '11px', color: C.textDim, marginTop: '8px' }}>
                A word can feel comfortable in reading but still be shaky in recall. Tracking skills separately means Study always targets the actual gap.
              </p>
            </Card>
          </div>

          {/* ══════════════════════════════════════════
              §5  HOW IT LEARNS
          ══════════════════════════════════════════ */}
          <div style={{ marginTop: '24px' }}>
            <SectionTitle title="How It Learns" color={C.blue} />
            <Card>
              <p style={{ fontSize: '13px', lineHeight: '1.65', color: C.text, marginBottom: '10px' }}>
                The app uses <span style={{ color: C.goldLight }}>SM-2 spaced repetition</span> — the same algorithm behind Anki. It schedules each skill card to reappear just before you'd forget it, so study time goes exactly where it's needed.
              </p>
              <p style={{ fontSize: '13px', lineHeight: '1.65', color: C.text }}>
                Rate honestly. <span style={{ color: C.red }}>Forgot</span> and <span style={{ color: C.orange }}>Barely</span> shrink the interval so the card returns sooner. <span style={{ color: C.blue }}>Obvious</span> stretches it further. The algorithm is forgiving — using <span style={{ color: C.red }}>Forgot</span> freely is far better than inflating your scores.
              </p>
            </Card>
          </div>

          {/* ══════════════════════════════════════════
              §6  TIPS
          ══════════════════════════════════════════ */}
          <div style={{ marginTop: '24px' }}>
            <SectionTitle title="Tips" color={C.amber} />
            <Card>
              <DrillRow icon="🕐" name="Short daily sessions beat long weekly ones"
                desc="10 minutes a day keeps the study queue manageable. Skipping a week creates a backlog that's demoralising to clear." />
              <DrillRow icon="🔮" name="Start Study early"
                desc="SRS needs time to build spacing for early vocabulary. Start it as soon as it unlocks at 15 words." />
              <DrillRow icon="📝" name="Use Sentence Builder when words feel mechanical"
                desc="Sentence context makes isolated vocabulary click. A word you've drilled a hundred times suddenly feels real in a sentence." />
            </Card>
          </div>

          {/* footer */}
          <p style={{
            textAlign: 'center',
            fontSize: '10px',
            marginTop: '32px',
            color: C.textDim,
            letterSpacing: '0.1em',
          }}>
            Accidental Learning • HanziSamurai
          </p>

        </div>
      </div>
    </div>
  );
}
