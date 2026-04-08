import React, { useState } from "react";

const AMBER = "#c8a050";
const DARK_BG = "#0f0a06";
const CARD_BG = "#1a1410";

// ─── Shared Components ───────────────────────────────────────────────

const Badge = ({ children, color = "#78716c", small }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      fontSize: small ? 9 : 11,
      fontWeight: 600,
      padding: small ? "1px 6px" : "2px 8px",
      borderRadius: 999,
      background: color + "18",
      color: color,
      border: `1px solid ${color}30`,
      letterSpacing: "0.04em",
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </span>
);

const SectionLabel = ({ children, color = "#a8a29e" }) => (
  <div
    style={{
      fontSize: 10,
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.14em",
      color,
      marginBottom: 6,
    }}
  >
    {children}
  </div>
);

const Divider = () => (
  <div
    style={{
      height: 1,
      background:
        "linear-gradient(90deg, transparent, rgba(200,160,80,0.15) 30%, rgba(200,160,80,0.15) 70%, transparent)",
      margin: "12px 0",
    }}
  />
);

// ─── VOCABULARY IMPROVEMENTS ─────────────────────────────────────────

const VocabWordCard = ({ hanzi, pinyin, english, type, hsk, studied, mastery }) => {
  const hskColors = { 1: "#10b981", 2: "#0ea5e9", 3: "#8b5cf6", 0: "#78716c" };
  const typeColors = {
    noun: "#f59e0b",
    verb: "#ef4444",
    adj: "#a78bfa",
    adv: "#60a5fa",
    conj: "#34d399",
  };
  const color = hskColors[hsk] || "#78716c";
  const masteryWidth = mastery ?? 0;

  return (
    <div
      style={{
        background: studied ? `${color}08` : "rgba(30,25,20,0.6)",
        border: `1px solid ${studied ? color + "25" : "rgba(120,113,108,0.15)"}`,
        borderRadius: 12,
        padding: "10px 8px 8px",
        textAlign: "center",
        position: "relative",
        opacity: studied ? 1 : 0.45,
        cursor: "pointer",
        transition: "all 0.15s",
        overflow: "hidden",
      }}
    >
      {/* Subtle mastery progress at bottom */}
      {studied && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 2,
            background: "rgba(120,113,108,0.1)",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${masteryWidth}%`,
              background: `linear-gradient(90deg, ${color}60, ${color})`,
              borderRadius: 1,
              transition: "width 0.4s",
            }}
          />
        </div>
      )}

      {/* Type accent line — left edge */}
      {type && typeColors[type] && (
        <div
          style={{
            position: "absolute",
            top: 6,
            left: 0,
            bottom: 6,
            width: 2.5,
            borderRadius: "0 2px 2px 0",
            background: typeColors[type] + "80",
          }}
        />
      )}

      {/* HSK dot — top right */}
      <div
        style={{
          position: "absolute",
          top: 5,
          right: 6,
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: color,
          opacity: 0.7,
          boxShadow: `0 0 4px ${color}40`,
        }}
      />

      {/* Hanzi */}
      <div
        style={{
          fontFamily: "'Noto Serif SC', serif",
          fontSize: hanzi.length <= 2 ? 28 : hanzi.length === 3 ? 22 : 18,
          fontWeight: 700,
          color: studied ? "#fff" : "#57534e",
          lineHeight: 1.2,
          marginBottom: 2,
        }}
      >
        {hanzi}
      </div>

      {/* Pinyin */}
      <div
        style={{
          fontSize: 12,
          color: studied ? "#d4a855" : "#57534e",
          lineHeight: 1.3,
        }}
      >
        {pinyin}
      </div>

      {/* English — single line */}
      <div
        style={{
          fontSize: 10,
          color: studied ? "#a8a29e" : "#57534e",
          lineHeight: 1.3,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {english}
      </div>

      {/* Type chip — compact bottom center */}
      {type && studied && (
        <div style={{ marginTop: 4 }}>
          <span
            style={{
              fontSize: 8,
              fontWeight: 600,
              padding: "1px 5px",
              borderRadius: 3,
              background: (typeColors[type] || "#78716c") + "15",
              color: (typeColors[type] || "#78716c") + "cc",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            {type}
          </span>
        </div>
      )}

      {/* Lock overlay */}
      {!studied && (
        <div
          style={{
            position: "absolute",
            top: 4,
            left: 6,
            fontSize: 9,
            opacity: 0.5,
          }}
        >
          🔒
        </div>
      )}
    </div>
  );
};

const VocabSketch = () => {
  const [activeTab, setActiveTab] = useState("words");
  const [hskFilter, setHskFilter] = useState(0);

  const sampleWords = [
    { hanzi: "你好", pinyin: "nǐ hǎo", english: "hello", type: "noun", hsk: 1, studied: true, mastery: 95 },
    { hanzi: "谢谢", pinyin: "xiè xiè", english: "thank you", type: "verb", hsk: 1, studied: true, mastery: 80 },
    { hanzi: "学生", pinyin: "xué shēng", english: "student", type: "noun", hsk: 1, studied: true, mastery: 60 },
    { hanzi: "工作", pinyin: "gōng zuò", english: "to work", type: "verb", hsk: 1, studied: true, mastery: 45 },
    { hanzi: "漂亮", pinyin: "piào liang", english: "beautiful", type: "adj", hsk: 1, studied: true, mastery: 30 },
    { hanzi: "但是", pinyin: "dàn shì", english: "but", type: "conj", hsk: 2, studied: false, mastery: 0 },
    { hanzi: "已经", pinyin: "yǐ jīng", english: "already", type: "adv", hsk: 2, studied: true, mastery: 55 },
    { hanzi: "快乐", pinyin: "kuài lè", english: "happy", type: "adj", hsk: 2, studied: true, mastery: 20 },
  ];

  const tabs = [
    { id: "words", label: "Words", color: "#d4a855" },
    { id: "grammar", label: "Grammar", color: "#a78bfa" },
    { id: "cries", label: "Battle Cries", color: "#ef4444" },
  ];

  return (
    <div
      style={{
        background: "linear-gradient(180deg, #0c0907 0%, #141010 100%)",
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid rgba(200,160,80,0.08)",
      }}
    >
      {/* ═══ IMPROVEMENT: Unified compact header ═══ */}
      <div style={{ padding: "12px 16px 0" }}>
        {/* Row 1: Back + Tabs + Count */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <button
            style={{
              background: "none",
              border: "none",
              color: "#78716c",
              fontSize: 16,
              cursor: "pointer",
              padding: 4,
            }}
          >
            ←
          </button>

          {/* IMPROVEMENT: Pill tabs with active indicator dot instead of bg change */}
          <div
            style={{
              display: "flex",
              gap: 2,
              background: "rgba(120,113,108,0.08)",
              borderRadius: 20,
              padding: 2,
            }}
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                style={{
                  background: activeTab === t.id ? "rgba(30,25,20,0.9)" : "transparent",
                  border: "none",
                  color: activeTab === t.id ? t.color : "#57534e",
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "5px 14px",
                  borderRadius: 18,
                  cursor: "pointer",
                  transition: "all 0.15s",
                  position: "relative",
                }}
              >
                {t.label}
                {activeTab === t.id && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: 2,
                      left: "50%",
                      transform: "translateX(-50%)",
                      width: 4,
                      height: 4,
                      borderRadius: "50%",
                      background: t.color,
                    }}
                  />
                )}
              </button>
            ))}
          </div>

          <span style={{ marginLeft: "auto", fontSize: 12, color: "#57534e", fontVariantNumeric: "tabular-nums" }}>
            15<span style={{ color: "#3f3f46", margin: "0 2px" }}>/</span>456
          </span>
        </div>

        {/* Row 2: IMPROVEMENT — Search with integrated filter chips */}
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10 }}>
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              background: "rgba(120,113,108,0.06)",
              border: "1px solid rgba(120,113,108,0.12)",
              borderRadius: 10,
              padding: "0 10px",
              gap: 6,
            }}
          >
            <span style={{ color: "#57534e", fontSize: 13 }}>🔍</span>
            <input
              type="text"
              placeholder="Search hanzi, pinyin, english..."
              style={{
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#d6d3d1",
                fontSize: 12,
                padding: "8px 0",
                flex: 1,
                fontFamily: "inherit",
              }}
            />
          </div>
        </div>

        {/* Row 3: IMPROVEMENT — Horizontal scroll filter chips, more compact */}
        <div
          style={{
            display: "flex",
            gap: 6,
            overflowX: "auto",
            paddingBottom: 10,
            scrollbarWidth: "none",
          }}
        >
          {[
            { label: "All HSK", active: hskFilter === 0, onClick: () => setHskFilter(0) },
            { label: "HSK 1", color: "#10b981", active: hskFilter === 1, onClick: () => setHskFilter(1) },
            { label: "HSK 2", color: "#0ea5e9", active: hskFilter === 2, onClick: () => setHskFilter(2) },
            { label: "HSK 3", color: "#8b5cf6", active: hskFilter === 3, onClick: () => setHskFilter(3) },
          ].map((f, i) => (
            <button
              key={i}
              onClick={f.onClick}
              style={{
                background: f.active ? (f.color || AMBER) + "15" : "transparent",
                border: `1px solid ${f.active ? (f.color || AMBER) + "40" : "rgba(120,113,108,0.15)"}`,
                color: f.active ? f.color || AMBER : "#78716c",
                fontSize: 10,
                fontWeight: 600,
                padding: "3px 10px",
                borderRadius: 999,
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.12s",
              }}
            >
              {f.label}
            </button>
          ))}
          <div style={{ width: 1, background: "rgba(120,113,108,0.1)", margin: "2px 2px", flexShrink: 0 }} />
          {["Noun", "Verb", "Adj"].map((t) => (
            <button
              key={t}
              style={{
                background: "transparent",
                border: "1px solid rgba(120,113,108,0.15)",
                color: "#78716c",
                fontSize: 10,
                fontWeight: 600,
                padding: "3px 10px",
                borderRadius: 999,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {t}
            </button>
          ))}
          <div style={{ width: 1, background: "rgba(120,113,108,0.1)", margin: "2px 2px", flexShrink: 0 }} />
          <button
            style={{
              background: "transparent",
              border: "1px solid rgba(120,113,108,0.15)",
              color: "#78716c",
              fontSize: 10,
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: 999,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            A→Z ▾
          </button>
          <button
            style={{
              background: AMBER + "15",
              border: `1px solid ${AMBER}40`,
              color: AMBER,
              fontSize: 10,
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: 999,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            🔓 Unlocked
          </button>
        </div>
      </div>

      {/* Gradient separator */}
      <div
        style={{
          height: 1,
          background: "linear-gradient(90deg, transparent, rgba(200,160,80,0.12) 30%, rgba(200,160,80,0.12) 70%, transparent)",
        }}
      />

      {/* ═══ IMPROVEMENT: HSK level header — more compact, inline progress ═══ */}
      <div style={{ padding: "10px 16px 6px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Badge color="#10b981">HSK 1</Badge>
          {/* IMPROVEMENT: Inline progress ring instead of wide bar */}
          <div style={{ flex: 1, height: 3, background: "rgba(16,185,129,0.08)", borderRadius: 2 }}>
            <div
              style={{
                height: "100%",
                width: "75%",
                background: "linear-gradient(90deg, #10b98140, #10b981)",
                borderRadius: 2,
              }}
            />
          </div>
          <span style={{ fontSize: 10, color: "#10b981", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            12/16
          </span>
        </div>

        {/* ═══ IMPROVEMENT: Word grid — cleaner cards with mastery indicator ═══ */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 8,
          }}
        >
          {sampleWords.slice(0, 6).map((w, i) => (
            <VocabWordCard key={i} {...w} />
          ))}
        </div>
      </div>

      {/* HSK 2 section */}
      <div style={{ padding: "10px 16px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Badge color="#0ea5e9">HSK 2</Badge>
          <div style={{ flex: 1, height: 3, background: "rgba(14,165,233,0.08)", borderRadius: 2 }}>
            <div
              style={{
                height: "100%",
                width: "35%",
                background: "linear-gradient(90deg, #0ea5e940, #0ea5e9)",
                borderRadius: 2,
              }}
            />
          </div>
          <span style={{ fontSize: 10, color: "#0ea5e9", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            5/14
          </span>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 8,
          }}
        >
          {sampleWords.slice(5, 8).map((w, i) => (
            <VocabWordCard key={i} {...w} />
          ))}
        </div>
      </div>
    </div>
  );
};

// ─── VISIONS IMPROVEMENTS ────────────────────────────────────────────

const VisionsSketch = () => {
  const [view, setView] = useState("select"); // select | card | results
  const [flipped, setFlipped] = useState(false);

  const modes = [
    {
      id: "recall",
      icon: "📖",
      title: "Active Recall",
      zh: "主动回忆",
      desc: "English → Hanzi + Pinyin",
      color: "#8b5cf6",
      count: 6,
    },
    {
      id: "recognition",
      icon: "👁️",
      title: "Recognition",
      zh: "识别",
      desc: "Hanzi → Pinyin + English",
      color: "#6366f1",
      count: 4,
    },
    {
      id: "listening",
      icon: "🎧",
      title: "Listening",
      zh: "听力",
      desc: "Audio → Full Card",
      color: "#a855f7",
      count: 5,
    },
  ];

  const results = [
    { hanzi: "学生", pinyin: "xué shēng", english: "student", rating: 5, tier: "Strong" },
    { hanzi: "工作", pinyin: "gōng zuò", english: "to work", rating: 4, tier: "Good" },
    { hanzi: "漂亮", pinyin: "piào liang", english: "beautiful", rating: 4, tier: "Good" },
    { hanzi: "已经", pinyin: "yǐ jīng", english: "already", rating: 3, tier: "Learning" },
    { hanzi: "快乐", pinyin: "kuài lè", english: "happy", rating: 0, tier: "Learning" },
  ];

  const ratingColors = { 0: "#dc2626", 3: "#d97706", 4: "#16a34a", 5: "#2563eb" };
  const ratingLabels = { 0: "Forgot", 3: "Barely", 4: "Got it", 5: "Obvious" };

  if (view === "results") {
    return (
      <div
        style={{
          background: DARK_BG,
          borderRadius: 16,
          overflow: "hidden",
          border: "1px solid rgba(200,160,80,0.08)",
          position: "relative",
        }}
      >
        {/* Background glyph */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              fontFamily: "'Noto Serif SC', serif",
              fontSize: 200,
              color: "rgba(139,92,246,0.04)",
              lineHeight: 1,
            }}
          >
            完
          </span>
        </div>

        {/* Header */}
        <div style={{ padding: "14px 16px 8px", textAlign: "center", position: "relative", zIndex: 1 }}>
          <div
            style={{
              fontFamily: "'Cinzel', serif",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.2em",
              color: "#a78bfa",
              textTransform: "uppercase",
            }}
          >
            Session Complete
          </div>
        </div>
        <Divider />

        {/* IMPROVEMENT: Compact stats — horizontal bar chart instead of just numbers */}
        <div style={{ padding: "4px 16px 8px", position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            {[
              { label: "Forgot", count: 1, color: "#dc2626" },
              { label: "Barely", count: 1, color: "#d97706" },
              { label: "Got it", count: 2, color: "#16a34a" },
              { label: "Obvious", count: 1, color: "#2563eb" },
            ].map((s) => (
              <div key={s.label} style={{ flex: 1, textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{s.count}</div>
                <div style={{ fontSize: 9, color: "#78716c" }}>{s.label}</div>
                {/* Mini bar underneath */}
                <div
                  style={{
                    height: 2,
                    borderRadius: 1,
                    background: s.color + "30",
                    marginTop: 4,
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${(s.count / 5) * 100}%`,
                      background: s.color,
                      borderRadius: 1,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, fontSize: 11 }}>
            <span style={{ color: "#a8a29e" }}>
              Avg <span style={{ fontWeight: 700, color: AMBER }}>3.2</span>
              <span style={{ color: "#57534e" }}>/5</span>
            </span>
          </div>
        </div>

        {/* IMPROVEMENT: Result list — grouped by outcome with cleaner rows */}
        <div style={{ padding: "0 12px 12px", position: "relative", zIndex: 1 }}>
          <SectionLabel color="#22c55e80">
            Knew it · 3 words
          </SectionLabel>
          {results
            .filter((r) => r.rating >= 4)
            .map((r, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "6px 10px",
                  marginBottom: 4,
                  borderRadius: 8,
                  background: "rgba(120,53,15,0.08)",
                  border: "1px solid rgba(180,83,9,0.12)",
                }}
              >
                <span
                  style={{
                    fontFamily: "'Noto Serif SC', serif",
                    fontSize: 18,
                    fontWeight: 700,
                    color: "rgba(217,169,78,0.85)",
                    width: 32,
                    textAlign: "center",
                    flexShrink: 0,
                  }}
                >
                  {r.hanzi}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: "#d4a855" }}>{r.pinyin}</div>
                  <div
                    style={{
                      fontSize: 10,
                      color: "#a8a29e",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {r.english}
                  </div>
                </div>
                {/* IMPROVEMENT: Rating as colored dot + label, tier as subtle text */}
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <Badge color={ratingColors[r.rating]} small>
                    {ratingLabels[r.rating]}
                  </Badge>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    minWidth: 40,
                    flexShrink: 0,
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e" }} />
                  <span style={{ fontSize: 8, color: "#78716c", marginTop: 2 }}>{r.tier}</span>
                </div>
              </div>
            ))}

          <div style={{ marginTop: 8 }}>
            <SectionLabel color="#f59e0b80">
              Needs practice · 2 words
            </SectionLabel>
            {results
              .filter((r) => r.rating < 4)
              .map((r, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "6px 10px",
                    marginBottom: 4,
                    borderRadius: 8,
                    background: "rgba(120,53,15,0.08)",
                    border: "1px solid rgba(180,83,9,0.12)",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Noto Serif SC', serif",
                      fontSize: 18,
                      fontWeight: 700,
                      color: "rgba(217,169,78,0.85)",
                      width: 32,
                      textAlign: "center",
                      flexShrink: 0,
                    }}
                  >
                    {r.hanzi}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, color: "#d4a855" }}>{r.pinyin}</div>
                    <div
                      style={{
                        fontSize: 10,
                        color: "#a8a29e",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {r.english}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <Badge color={ratingColors[r.rating]} small>
                      {ratingLabels[r.rating]}
                    </Badge>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      minWidth: 40,
                      flexShrink: 0,
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#f59e0b" }} />
                    <span style={{ fontSize: 8, color: "#78716c", marginTop: 2 }}>{r.tier}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ padding: "0 16px 14px", display: "flex", gap: 10, position: "relative", zIndex: 1 }}>
          <button
            onClick={() => setView("select")}
            style={{
              flex: 1,
              padding: "10px 0",
              background: "transparent",
              border: `1px solid ${AMBER}40`,
              borderRadius: 8,
              color: AMBER,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "'Cinzel', serif",
              letterSpacing: "0.05em",
            }}
          >
            Another Round
          </button>
          <button
            onClick={() => setView("select")}
            style={{
              flex: 1,
              padding: "10px 0",
              background: `linear-gradient(135deg, ${AMBER}25, ${AMBER}10)`,
              border: `1px solid ${AMBER}50`,
              borderRadius: 8,
              color: AMBER,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "'Cinzel', serif",
              letterSpacing: "0.05em",
            }}
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  if (view === "card") {
    return (
      <div
        style={{
          background: DARK_BG,
          borderRadius: 16,
          overflow: "hidden",
          border: "1px solid rgba(200,160,80,0.08)",
          position: "relative",
        }}
      >
        {/* Background glyph */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              fontFamily: "'Noto Serif SC', serif",
              fontSize: 200,
              color: "rgba(217,169,78,0.03)",
              lineHeight: 1,
            }}
          >
            学
          </span>
        </div>

        {/* IMPROVEMENT: Cleaner header with mode icon + progress */}
        <div style={{ padding: "10px 16px 0", position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <button
              onClick={() => setView("select")}
              style={{ background: "none", border: "none", color: "#78716c", fontSize: 14, cursor: "pointer", padding: 4 }}
            >
              ←
            </button>
            <div style={{ flex: 1, textAlign: "center" }}>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.12em",
                  color: "rgba(217,169,78,0.5)",
                  display: "block",
                }}
              >
                Smart Mix
              </span>
              <span
                style={{
                  fontFamily: "'Cinzel', serif",
                  fontSize: 14,
                  fontWeight: 700,
                  color: "#d9a94e",
                  letterSpacing: "0.08em",
                }}
              >
                Active Recall
              </span>
              <span style={{ display: "block", fontSize: 10, color: "#78716c" }}>3 / 15</span>
            </div>
            <div style={{ width: 24 }} />
          </div>
          {/* IMPROVEMENT: Segmented progress bar showing batches */}
          <div style={{ display: "flex", gap: 2, marginTop: 8, height: 3 }}>
            <div
              style={{
                flex: 6,
                borderRadius: 2,
                background: "rgba(139,92,246,0.15)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: "50%",
                  background: "linear-gradient(90deg, #92400e, #d97706)",
                  borderRadius: 2,
                }}
              />
            </div>
            <div style={{ flex: 4, borderRadius: 2, background: "rgba(99,102,241,0.12)" }} />
            <div style={{ flex: 5, borderRadius: 2, background: "rgba(168,85,247,0.12)" }} />
          </div>
          {/* Batch labels under progress */}
          <div style={{ display: "flex", gap: 2, marginTop: 2, marginBottom: 6 }}>
            <div style={{ flex: 6, textAlign: "center" }}>
              <span style={{ fontSize: 8, color: "#8b5cf6", opacity: 0.7 }}>Recall ×6</span>
            </div>
            <div style={{ flex: 4, textAlign: "center" }}>
              <span style={{ fontSize: 8, color: "#6366f1", opacity: 0.5 }}>Recognition ×4</span>
            </div>
            <div style={{ flex: 5, textAlign: "center" }}>
              <span style={{ fontSize: 8, color: "#a855f7", opacity: 0.5 }}>Listening ×5</span>
            </div>
          </div>
        </div>

        {/* ═══ IMPROVEMENT: Card — cleaner, bigger tap target, better info hierarchy ═══ */}
        <div
          style={{
            padding: "8px 20px 16px",
            position: "relative",
            zIndex: 1,
            cursor: "pointer",
          }}
          onClick={() => setFlipped(!flipped)}
        >
          <div
            style={{
              background: `linear-gradient(165deg, rgba(40,30,20,0.95), rgba(20,16,12,0.98))`,
              border: "1px solid rgba(200,160,80,0.12)",
              borderRadius: 16,
              minHeight: 280,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 24,
              position: "relative",
              boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
            }}
          >
            {/* Top badges */}
            <div
              style={{
                position: "absolute",
                top: 12,
                left: 14,
                right: 14,
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <Badge color="#10b981" small>HSK 1</Badge>
              <Badge color="#f59e0b" small>🏷 Noun</Badge>
            </div>

            {!flipped ? (
              /* ═══ FRONT — Active Recall: show English prompt ═══ */
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    fontSize: 11,
                    color: "#a8a29e",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    marginBottom: 12,
                  }}
                >
                  What is this in Chinese?
                </div>
                <div style={{ fontSize: 26, fontWeight: 500, color: "#d4c4a0", lineHeight: 1.4, marginBottom: 8 }}>
                  student
                </div>
                <div style={{ fontSize: 9, color: "#57534e", letterSpacing: "0.1em" }}>2 characters</div>

                {/* IMPROVEMENT: Tap hint — subtle, disappears after first card */}
                <div
                  style={{
                    marginTop: 24,
                    fontSize: 10,
                    color: "#57534e40",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: 14 }}>👆</span> tap to reveal
                </div>
              </div>
            ) : (
              /* ═══ BACK — Reveal with enrichment ═══ */
              <div style={{ textAlign: "center", width: "100%" }}>
                <div
                  style={{
                    fontFamily: "'Noto Serif SC', serif",
                    fontSize: 48,
                    fontWeight: 700,
                    color: "#fff",
                    lineHeight: 1.1,
                    textShadow: "0 0 24px rgba(232,200,104,0.3)",
                  }}
                >
                  学生
                </div>
                <div style={{ fontSize: 16, color: AMBER, marginTop: 4, letterSpacing: "0.1em" }}>
                  xué shēng
                </div>
                <div style={{ fontSize: 13, color: "#a89070", marginTop: 2, fontVariant: "small-caps" }}>
                  student
                </div>

                <Divider />

                {/* IMPROVEMENT: Breakdown inline, speaker button integrated */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <button
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: "rgba(200,160,80,0.06)",
                      border: "1px solid rgba(200,160,80,0.12)",
                      color: AMBER,
                      fontSize: 12,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    🔊
                  </button>
                  {[
                    { char: "学", meaning: "learn" },
                    { char: "生", meaning: "life/birth" },
                  ].map((b, i) => (
                    <React.Fragment key={i}>
                      {i > 0 && <span style={{ color: "#57534e", fontSize: 12 }}>+</span>}
                      <div
                        style={{
                          background: "rgba(30,25,20,0.8)",
                          border: "1px solid rgba(120,113,108,0.15)",
                          borderRadius: 8,
                          padding: "4px 10px",
                          textAlign: "center",
                        }}
                      >
                        <div style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 16, color: "#fff", fontWeight: 700 }}>
                          {b.char}
                        </div>
                        <div style={{ fontSize: 9, color: "#a8a29e" }}>{b.meaning}</div>
                      </div>
                    </React.Fragment>
                  ))}
                </div>

                {/* IMPROVEMENT: Example sentence — compact */}
                <div
                  style={{
                    background: "rgba(30,25,20,0.6)",
                    border: "1px solid rgba(120,113,108,0.1)",
                    borderRadius: 8,
                    padding: "6px 10px",
                    textAlign: "left",
                    marginTop: 4,
                  }}
                >
                  <div style={{ fontSize: 12, color: "#fff" }}>
                    我是<span style={{ color: AMBER, fontWeight: 700 }}>学生</span>。
                  </div>
                  <div style={{ fontSize: 10, color: "#a8a29e" }}>I am a student.</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ═══ IMPROVEMENT: Rating buttons — bigger, colored fills on tap ═══ */}
        {flipped && (
          <div style={{ padding: "0 16px 14px", position: "relative", zIndex: 1 }}>
            <div style={{ display: "flex", gap: 6 }}>
              {[
                { label: "Forgot", color: "#dc2626", icon: "✕" },
                { label: "Barely", color: "#d97706", icon: "~" },
                { label: "Got it", color: "#16a34a", icon: "✓" },
                { label: "Obvious", color: "#2563eb", icon: "★" },
              ].map((btn) => (
                <button
                  key={btn.label}
                  onClick={() => setView("results")}
                  style={{
                    flex: 1,
                    padding: "10px 4px 8px",
                    background: `${btn.color}10`,
                    border: `1px solid ${btn.color}35`,
                    borderRadius: 10,
                    cursor: "pointer",
                    textAlign: "center",
                    transition: "all 0.12s",
                  }}
                >
                  <div style={{ fontSize: 16, color: btn.color, marginBottom: 2 }}>{btn.icon}</div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: btn.color, letterSpacing: "0.03em" }}>
                    {btn.label}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ═══ MODE SELECT ═══
  return (
    <div
      style={{
        background: DARK_BG,
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid rgba(200,160,80,0.08)",
        position: "relative",
      }}
    >
      {/* Background glyph */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            fontFamily: "'Noto Serif SC', serif",
            fontSize: 220,
            color: "rgba(217,169,78,0.04)",
            lineHeight: 1,
          }}
        >
          幻
        </span>
      </div>

      {/* Header */}
      <div style={{ padding: "14px 16px 6px", position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button style={{ background: "none", border: "none", color: "#57534e", fontSize: 14, cursor: "pointer", padding: 4 }}>
            ←
          </button>
          <span
            style={{
              fontFamily: "'Cinzel', serif",
              fontSize: 14,
              fontWeight: 700,
              letterSpacing: "0.2em",
              color: AMBER,
            }}
          >
            VISIONS
          </span>
          <div style={{ width: 24 }} />
        </div>
      </div>

      <Divider />

      <div style={{ padding: "4px 16px 16px", position: "relative", zIndex: 1 }}>
        <div
          style={{
            textAlign: "center",
            fontSize: 10,
            color: "#57534e",
            textTransform: "uppercase",
            letterSpacing: "0.15em",
            marginBottom: 12,
            fontFamily: "'Cinzel', serif",
          }}
        >
          Choose your training mode
        </div>

        {/* IMPROVEMENT: Smart Mix — clearer visual distinction as primary */}
        <button
          onClick={() => setView("card")}
          style={{
            width: "100%",
            padding: "14px 16px",
            borderRadius: 12,
            background: "linear-gradient(135deg, rgba(120,60,10,0.45) 0%, rgba(15,10,6,0.85) 100%)",
            border: `1px solid ${AMBER}50`,
            boxShadow: `0 0 24px rgba(217,169,78,0.12), inset 0 1px 0 rgba(217,169,78,0.06)`,
            cursor: "pointer",
            textAlign: "left",
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                <span
                  style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: 14,
                    fontWeight: 700,
                    color: AMBER,
                    letterSpacing: "0.05em",
                  }}
                >
                  Smart Mix
                </span>
                <Badge color={AMBER} small>
                  Recommended
                </Badge>
              </div>
              <span style={{ fontSize: 11, color: "#a8a29e" }}>Optimal practice — skills grouped in batches</span>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: AMBER, lineHeight: 1 }}>15</div>
              <div style={{ fontSize: 9, color: "#78716c" }}>cards</div>
            </div>
          </div>

          {/* IMPROVEMENT: Batch preview as colored segments instead of plain tags */}
          <div style={{ display: "flex", gap: 3, marginTop: 10, height: 4, borderRadius: 2, overflow: "hidden" }}>
            <div style={{ flex: 6, background: "#8b5cf640", borderRadius: 2 }} />
            <div style={{ flex: 4, background: "#6366f140", borderRadius: 2 }} />
            <div style={{ flex: 5, background: "#a855f740", borderRadius: 2 }} />
          </div>
          <div style={{ display: "flex", gap: 3, marginTop: 3 }}>
            <span style={{ flex: 6, fontSize: 8, color: "#8b5cf6", opacity: 0.7, textAlign: "center" }}>6 Recall</span>
            <span style={{ flex: 4, fontSize: 8, color: "#6366f1", opacity: 0.7, textAlign: "center" }}>4 Recognition</span>
            <span style={{ flex: 5, fontSize: 8, color: "#a855f7", opacity: 0.7, textAlign: "center" }}>5 Listening</span>
          </div>
        </button>

        {/* Divider */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0 12px" }}>
          <div style={{ flex: 1, height: 1, background: "rgba(200,160,80,0.06)" }} />
          <span style={{ fontSize: 9, color: "#57534e", textTransform: "uppercase", letterSpacing: "0.12em" }}>
            or pick a skill
          </span>
          <div style={{ flex: 1, height: 1, background: "rgba(200,160,80,0.06)" }} />
        </div>

        {/* IMPROVEMENT: Mode cards — accent line + icon more prominent */}
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => setView("card")}
            style={{
              width: "100%",
              padding: "12px 14px",
              borderRadius: 10,
              background: "rgba(15,10,6,0.85)",
              border: `1px solid ${m.color}20`,
              borderLeft: `3px solid ${m.color}80`,
              marginBottom: 8,
              cursor: "pointer",
              textAlign: "left",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span style={{ fontSize: 20 }}>{m.icon}</span>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 1 }}>
                <span
                  style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#e8e0d8",
                  }}
                >
                  {m.title}
                </span>
                <span
                  style={{
                    fontFamily: "'Noto Serif SC', serif",
                    fontSize: 14,
                    color: m.color + "cc",
                  }}
                >
                  {m.zh}
                </span>
              </div>
              <span style={{ fontSize: 11, color: "#a8a29e" }}>{m.desc}</span>
              {m.count > 0 && (
                <span style={{ display: "block", fontSize: 9, color: m.color + "70", marginTop: 2 }}>
                  {m.count} words need this most
                </span>
              )}
            </div>
            {m.count > 0 && (
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "rgba(200,160,80,0.5)" }}>{m.count}</div>
                <div style={{ fontSize: 8, color: "#57534e" }}>to review</div>
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};

// ─── MAIN SKETCH ─────────────────────────────────────────────────────

export default function UIImprovementSketch() {
  const [section, setSection] = useState("vocab");

  return (
    <div
      style={{
        background: "#080604",
        minHeight: "100vh",
        color: "#d6d3d1",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "24px 16px",
      }}
    >
      <div style={{ maxWidth: 420, margin: "0 auto" }}>
        {/* Title */}
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <h1
            style={{
              fontFamily: "'Cinzel', serif",
              fontSize: 18,
              fontWeight: 700,
              color: AMBER,
              letterSpacing: "0.15em",
              margin: 0,
            }}
          >
            UI IMPROVEMENT SKETCH
          </h1>
          <p style={{ fontSize: 11, color: "#78716c", margin: "6px 0 0" }}>
            Interactive mockups — click around to explore
          </p>
        </div>

        {/* Section toggle */}
        <div
          style={{
            display: "flex",
            gap: 4,
            marginBottom: 16,
            background: "rgba(120,113,108,0.06)",
            borderRadius: 10,
            padding: 3,
          }}
        >
          {[
            { id: "vocab", label: "Vocabulary" },
            { id: "visions", label: "Visions" },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              style={{
                flex: 1,
                padding: "8px 0",
                background: section === s.id ? "rgba(200,160,80,0.1)" : "transparent",
                border: section === s.id ? `1px solid ${AMBER}30` : "1px solid transparent",
                borderRadius: 8,
                color: section === s.id ? AMBER : "#78716c",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "'Cinzel', serif",
                letterSpacing: "0.08em",
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Key improvements annotation */}
        <div
          style={{
            background: "rgba(200,160,80,0.04)",
            border: "1px solid rgba(200,160,80,0.1)",
            borderRadius: 10,
            padding: "10px 14px",
            marginBottom: 16,
            fontSize: 11,
            color: "#a8a29e",
            lineHeight: 1.5,
          }}
        >
          {section === "vocab" ? (
            <>
              <div style={{ fontWeight: 700, color: AMBER, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>
                Key Vocabulary improvements
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>1.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Mastery bar</strong> on each card bottom — instant visual progress
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>2.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Type accent line</strong> on left edge — subtler than current full badges
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>3.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>HSK dot</strong> replaces full badge on cards — less clutter
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>4.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Filter chips</strong> unified in single scrollable row with separators
              </div>
              <div>
                <span style={{ color: "#d4a855" }}>5.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Progress bars</strong> thinner (3px) — cleaner, less dominant
              </div>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 700, color: AMBER, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>
                Key Visions improvements
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>1.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Segmented progress bar</strong> — shows batch composition at a glance
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>2.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Batch preview</strong> on Smart Mix — colored segments replace plain text tags
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>3.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Rating buttons</strong> — icon + color fill, bigger targets
              </div>
              <div style={{ marginBottom: 3 }}>
                <span style={{ color: "#d4a855" }}>4.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Mode icons</strong> more prominent with larger tap targets
              </div>
              <div>
                <span style={{ color: "#d4a855" }}>5.</span>{" "}
                <strong style={{ color: "#d6d3d1" }}>Session results</strong> — mini distribution bars under each rating stat
              </div>
            </>
          )}
        </div>

        {/* Sketch */}
        {section === "vocab" ? <VocabSketch /> : <VisionsSketch />}
      </div>
    </div>
  );
}