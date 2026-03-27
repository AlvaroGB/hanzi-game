import { useState } from 'react';

/* ─── colour palette (matches app theme) ─── */
const C = {
  bg:        '#120d07',
  surface:   '#1e1510',
  border:    '#3a2a1a',
  borderFaint:'#2a1e12',
  gold:      '#c8a050',
  goldLight: '#e8c868',
  amber:     '#f59e0b',
  text:      '#b0a080',
  textDim:   '#6a5a48',
  textBright:'#d4b87a',
  red:       '#f87171',
  orange:    '#fb923c',
  green:     '#4ade80',
  blue:      '#60a5fa',
  purple:    '#a78bfa',
  teal:      '#2dd4bf',
};

/* ─── tiny helpers ─── */
const SectionHeader = ({ icon, title, color = C.gold }) => (
  <div className="flex items-center gap-3 mb-4">
    <span style={{ fontSize: '22px', lineHeight: 1 }}>{icon}</span>
    <h2 className="font-bold tracking-widest uppercase text-sm" style={{ color, fontFamily: 'Cinzel, serif', letterSpacing: '0.12em' }}>
      {title}
    </h2>
    <div className="flex-1 h-px" style={{ background: `${color}30` }} />
  </div>
);

const Card = ({ children, style }) => (
  <div className="rounded-xl p-4 mb-3" style={{ background: C.surface, border: `1px solid ${C.border}`, ...style }}>
    {children}
  </div>
);

const Pill = ({ label, color, bg }) => (
  <span className="inline-block text-[11px] font-bold px-2.5 py-1 rounded-full mr-1.5 mb-1.5"
    style={{ color, background: bg || `${color}18`, border: `1px solid ${color}40` }}>
    {label}
  </span>
);

const Row = ({ icon, title, desc, titleColor = C.textBright }) => (
  <div className="flex items-start gap-3 mb-3 last:mb-0">
    <span style={{ fontSize: '18px', lineHeight: 1, marginTop: '1px', flexShrink: 0 }}>{icon}</span>
    <div>
      <p className="text-sm font-semibold mb-0.5" style={{ color: titleColor }}>{title}</p>
      <p className="text-xs leading-relaxed" style={{ color: C.text }}>{desc}</p>
    </div>
  </div>
);

/* ─── Feedback rating mini-display ─── */
const FeedbackRow = ({ value, label, color, desc }) => (
  <div className="flex items-center gap-3 mb-2.5 last:mb-0">
    <div className="rounded-lg px-3 py-1.5 text-center min-w-[72px]" style={{ background: `${color}14`, border: `1px solid ${color}35` }}>
      <span className="text-sm font-bold" style={{ color }}>{label}</span>
    </div>
    <p className="text-xs leading-relaxed flex-1" style={{ color: C.text }}>{desc}</p>
  </div>
);

/* ─── Collapsible ─── */
const Collapsible = ({ summary, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl overflow-hidden mb-3" style={{ border: `1px solid ${C.border}` }}>
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left"
        style={{ background: C.surface, color: C.goldLight }}
        onClick={() => setOpen(o => !o)}
      >
        <span className="text-sm font-bold tracking-wide" style={{ fontFamily: 'Cinzel, serif' }}>{summary}</span>
        <span className="text-base transition-transform duration-200" style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', color: C.textDim }}>▾</span>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1" style={{ background: C.bg }}>
          {children}
        </div>
      )}
    </div>
  );
};

/* ─── Skill badge ─── */
const SkillBadge = ({ skill, color, icon }) => (
  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: `${color}12`, border: `1px solid ${color}30` }}>
    <span style={{ fontSize: '13px' }}>{icon}</span>
    <span className="text-[11px] font-semibold" style={{ color }}>{skill}</span>
  </div>
);

/* ═══════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════ */
export default function GuideScreen({ onClose }) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col" style={{ background: C.bg }}>

      {/* ── Fixed header ── */}
      <div className="flex-shrink-0 flex items-center justify-between px-5 py-3 z-10"
        style={{ background: 'rgba(18,13,7,0.97)', borderBottom: `1px solid ${C.border}`, backdropFilter: 'blur(8px)' }}>
        <div>
          <h1 className="font-bold text-base tracking-widest" style={{ color: C.goldLight, fontFamily: 'Cinzel, serif' }}>Guide</h1>
          <p className="text-xs tracking-wider" style={{ color: C.textDim }}>HanziSamurai • Reference</p>
        </div>
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
          style={{ background: 'rgba(58,42,26,0.6)', border: `1px solid ${C.border}`, color: C.textDim }}
          onMouseEnter={e => { e.currentTarget.style.color = C.gold; e.currentTarget.style.borderColor = C.gold + '60'; }}
          onMouseLeave={e => { e.currentTarget.style.color = C.textDim; e.currentTarget.style.borderColor = C.border; }}
        >
          ✕
        </button>
      </div>

      {/* ── Scrollable body ── */}
      <div className="flex-1 overflow-y-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
        <div className="px-4 pt-6 pb-24 max-w-2xl mx-auto">

          {/* ══════════════════════════════════════════
              §1  HERO
          ══════════════════════════════════════════ */}
          <div className="text-center mb-8">
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>⚔️</div>
            <h2 className="text-2xl md:text-3xl font-bold mb-2" style={{ color: C.goldLight, fontFamily: 'Cinzel, serif' }}>
              HanziSamurai
            </h2>
            <p className="text-sm leading-relaxed mb-4" style={{ color: C.text }}>
              A Chinese vocabulary trainer built around <span style={{ color: C.gold }}>spaced repetition</span> — the same science behind Anki, but woven into an action game. Every word you encounter is tracked across <span style={{ color: C.gold }}>6 separate skills</span>, each on its own personalized review schedule.
            </p>
            {/* 6 skills pill row */}
            <div className="flex flex-wrap justify-center gap-2 mb-4">
              <SkillBadge skill="Recall"      color={C.amber}  icon="📖" />
              <SkillBadge skill="Recognition" color={C.teal}   icon="👁️" />
              <SkillBadge skill="Listening"   color={C.blue}   icon="🎧" />
              <SkillBadge skill="Production"  color={C.purple} icon="✍️" />
              <SkillBadge skill="Phonetics"   color={C.orange} icon="🔤" />
              <SkillBadge skill="Writing"     color={C.green}  icon="🖊️" />
            </div>
            <p className="text-xs leading-relaxed" style={{ color: C.textDim }}>
              You can know a word in one dimension and still struggle in another. The system tracks each skill independently so reviews are always targeted.
            </p>
          </div>

          {/* ══════════════════════════════════════════
              §2  VISIONS
          ══════════════════════════════════════════ */}
          <SectionHeader icon="🔮" title="Visions" color={C.purple} />

          <p className="text-sm leading-relaxed mb-4" style={{ color: C.text }}>
            The main study mode. Smart Mix selects the most due cards from your weakest skills, then serves the right drill type to exercise them.
          </p>

          {/* Core drills */}
          <Card>
            <p className="text-[10px] font-bold tracking-widest uppercase mb-3" style={{ color: C.textDim }}>Core Drills</p>
            <Row icon="📖" title="Active Recall" titleColor={C.amber}
              desc="Given the English meaning → recall the Hanzi + Pinyin. The hardest direction: forces production from memory." />
            <Row icon="👁️" title="Recognition" titleColor={C.teal}
              desc="Given the Hanzi → identify Pinyin + English. The reading direction — closest to real-world use." />
            <Row icon="🎧" title="Listening" titleColor={C.blue}
              desc="Hear the audio → identify the full card. Trains your ear for natural speech without reading cues." />
          </Card>

          {/* Bonus drills */}
          <Card>
            <p className="text-[10px] font-bold tracking-widest uppercase mb-3" style={{ color: C.textDim }}>Bonus Drills — unlocked as your vocab grows</p>
            <div className="flex flex-wrap gap-1.5">
              <Pill label="🔤 Phonetics"    color={C.orange} />
              <Pill label="✍️ Fill-in-Blank" color={C.purple} />
              <Pill label="🔡 Char Meaning"  color={C.teal} />
              <Pill label="🔢 Measure Words" color={C.amber} />
              <Pill label="⟺ Antonyms"      color={C.red} />
              <Pill label="🔍 Spot the Diff" color={C.blue} />
              <Pill label="⚙️ Components"    color={C.green} />
              <Pill label="💬 In Context"    color={C.textBright} />
              <Pill label="🔗 Collocation"   color={C.purple} />
              <Pill label="📐 Grammar"       color={C.teal} />
            </div>
          </Card>

          {/* Feedback scale */}
          <Card>
            <p className="text-[10px] font-bold tracking-widest uppercase mb-3" style={{ color: C.textDim }}>Rating your answer</p>
            <FeedbackRow value={0} label="Forgot"  color={C.red}
              desc="Complete blank — card resets to day 0 and shows again soon." />
            <FeedbackRow value={3} label="Barely"  color={C.orange}
              desc="Recalled with effort — interval shortens, ease factor drops slightly." />
            <FeedbackRow value={4} label="Got it"  color={C.green}
              desc="Correct with normal effort — standard SM-2 progression, interval multiplied." />
            <FeedbackRow value={5} label="Obvious" color={C.blue}
              desc="Effortless — ease factor increases, next interval is longer than usual." />
          </Card>

          {/* ══════════════════════════════════════════
              §3  FORGE
          ══════════════════════════════════════════ */}
          <div className="mt-6">
            <SectionHeader icon="⚒️" title="Forge" color={C.orange} />
            <p className="text-sm leading-relaxed mb-4" style={{ color: C.text }}>
              Sentence-level practice using words you've already learned. Forge pushes your vocabulary from isolated recall into real usage patterns.
            </p>
            <Card>
              <Row icon="📝" title="Fill in the Blank" titleColor={C.orange}
                desc="A sentence with one word missing — choose from options or recall it. Tests contextual understanding." />
              <Row icon="🀄" title="Word Arrangement" titleColor={C.orange}
                desc="Arrange tiles into a grammatically correct Chinese sentence. Builds intuition for word order and particles." />
              <Row icon="🔄" title="Translation Pick" titleColor={C.orange}
                desc="Match a Chinese sentence to the correct English translation from several close options." />
              <Row icon="🖊️" title="Character Writing" titleColor={C.green}
                desc="Trace strokes in the correct order. Accuracy and stroke sequence both matter — this feeds your Writing skill score." />
            </Card>
            <p className="text-xs leading-relaxed" style={{ color: C.textDim }}>
              Choose a Spice level when entering Forge — higher spice introduces more unfamiliar grammar patterns and longer sentences.
            </p>
          </div>

          {/* ══════════════════════════════════════════
              §4  LIBRARY
          ══════════════════════════════════════════ */}
          <div className="mt-6">
            <SectionHeader icon="📚" title="Library" color={C.teal} />
            <p className="text-sm leading-relaxed mb-4" style={{ color: C.text }}>
              Every word you've encountered lives here. Browse, filter, and inspect your full vocabulary with per-skill mastery badges.
            </p>
            <Card>
              <Row icon="🏷️" title="HSK Tiers" titleColor={C.teal}
                desc="Words are tagged HSK 1–9+. HSK 1–3 is conversational basics; HSK 7–9 is near-native. Your settings control which tiers are active." />
              <Row icon="🎯" title="Skill Badges" titleColor={C.teal}
                desc="Each word card shows a badge for each of the 6 skills — colour-coded by mastery tier." />
              <Row icon="📊" title="Mastery Tiers" titleColor={C.teal}
                desc={null}
              />
              <div className="ml-7 flex flex-wrap gap-1.5 mt-1">
                <Pill label="Untouched" color={C.textDim} />
                <Pill label="Learning"  color={C.amber} />
                <Pill label="Good"      color={C.green} />
                <Pill label="Strong"    color={C.blue} />
              </div>
              <div className="mt-3">
                <Row icon="🔊" title="Pronunciation" titleColor={C.teal}
                  desc="Tap any word to hear native audio, see pinyin tone marks, and read example sentences in context." />
              </div>
            </Card>
          </div>

          {/* ══════════════════════════════════════════
              §5  SRS DEEP-DIVE (collapsible)
          ══════════════════════════════════════════ */}
          <div className="mt-6">
            <SectionHeader icon="🧠" title="Spaced Repetition" color={C.blue} />
            <p className="text-sm leading-relaxed mb-4" style={{ color: C.text }}>
              The SM-2 algorithm decides when each skill of each word is shown next — based on how well you rated it and how many times you've seen it.
            </p>

            <Collapsible summary="How SM-2 works ▸ intervals, ease, and scheduling">
              <div className="space-y-3 mt-2">
                <p className="text-xs leading-relaxed" style={{ color: C.text }}>
                  Every skill card has two key numbers: an <span style={{ color: C.goldLight }}>interval</span> (days until next review) and an <span style={{ color: C.goldLight }}>ease factor</span> (multiplier applied after each successful review). Rate a card <span style={{ color: C.green }}>Got it</span> and your next review is <code className="px-1 rounded" style={{ background: C.surface, color: C.amber }}>interval × ease</code> days away. Rate it <span style={{ color: C.blue }}>Obvious</span> and the ease factor grows, stretching future intervals even further.
                </p>
                <p className="text-xs leading-relaxed" style={{ color: C.text }}>
                  Each of the 6 skills has its own tuned parameters. <span style={{ color: C.teal }}>Recognition</span> starts with a longer initial interval because it's picked up faster. <span style={{ color: C.green }}>Writing</span> and <span style={{ color: C.purple }}>Production</span> decay quicker — they need more frequent reinforcement.
                </p>
                <div className="rounded-lg p-3" style={{ background: C.surface, border: `1px solid ${C.borderFaint}` }}>
                  <p className="text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: C.textDim }}>Per-skill initial intervals</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {[
                      ['Recall',      '1 day',  C.amber],
                      ['Recognition', '2 days', C.teal],
                      ['Listening',   '1 day',  C.blue],
                      ['Production',  '1 day',  C.purple],
                      ['Phonetics',   '2 days', C.orange],
                      ['Writing',     '1 day',  C.green],
                    ].map(([skill, intv, color]) => (
                      <div key={skill} className="flex items-center justify-between text-xs">
                        <span style={{ color }}>{skill}</span>
                        <span style={{ color: C.textDim }}>{intv}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: C.text }}>
                  <span style={{ color: C.goldLight }}>Due cards</span> are any skill cards whose <code className="px-1 rounded" style={{ background: C.surface, color: C.amber }}>nextReview</code> timestamp is in the past. The home screen counter shows how many are waiting. Reviews compound quickly when skipped — daily short sessions beat weekly marathons.
                </p>
              </div>
            </Collapsible>

            <Collapsible summary="Why 6 skills instead of one mastery score?">
              <p className="text-xs leading-relaxed mt-2" style={{ color: C.text }}>
                A single mastery number hides which dimension you're weak in. You might ace recognition (seeing 好 and knowing it means "good") but blank on active recall (hearing "good" and writing 好 with correct tones). Tracking skills separately means Visions always drills your actual weak points — not the ones you're already comfortable with.
              </p>
              <p className="text-xs leading-relaxed mt-2" style={{ color: C.text }}>
                The system also watches for <span style={{ color: C.gold }}>sibling effects</span> — getting a word right in context updates related skills slightly, so breakthroughs in one area accelerate others.
              </p>
            </Collapsible>
          </div>

          {/* ══════════════════════════════════════════
              §6  TIPS
          ══════════════════════════════════════════ */}
          <div className="mt-6">
            <SectionHeader icon="💡" title="Tips" color={C.amber} />
            <Card>
              <Row icon="🕐" title="Short sessions beat long ones"
                desc="10 minutes daily is far more effective than 1 hour weekly. SM-2 is designed for frequent short reviews." />
              <Row icon="🎯" title="Be honest with your ratings"
                desc="Rating Obvious when you barely remembered inflates intervals and creates gaps. Rate accurately — the algorithm handles the rest." />
              <Row icon="🔮" title="Start Visions early"
                desc="Visions unlocks after ~15 words. Start it as soon as you can — SRS needs time to build spacing for early vocabulary." />
              <Row icon="🔥" title="Streaks compound"
                desc="Consistent daily reviews prevent card pile-ups. Missing one day rarely hurts; missing a week creates a backlog that's demoralising to clear." />
              <Row icon="📚" title="Library is your mirror"
                desc="If you feel shaky on a topic, filter Library by HSK tier or skill. Seeing all Untouched cards gives you a clear picture of gaps." />
              <Row icon="⚒️" title="Forge for breakthrough moments"
                desc="If recognition feels mechanical, Forge's sentence context will suddenly make a word feel real. Use it after drilling isolated cards for a while." />
            </Card>
          </div>

          {/* footer */}
          <p className="text-center text-[10px] mt-8 pb-4" style={{ color: C.textDim, letterSpacing: '0.1em' }}>
            Accidental Learning • HanziSamurai
          </p>

        </div>
      </div>
    </div>
  );
}
