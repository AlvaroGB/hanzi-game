import { useEffect, useMemo } from 'react';
import './landing.css';

function useRevealObserver() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.getElementById('landing');
    if (!root) return;
    const targets = root.querySelectorAll('.rv');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('rv-in');
            observer.unobserve(entry.target);
          }
        });
      },
      { root: null, rootMargin: '0px 0px -10% 0px', threshold: 0.15 }
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
}

function TopBar() {
  return (
    <div className="topbar">
      <div className="container">
        <div className="brand">
          <span className="hanzi">多面</span>
          <span className="mark">DuōMiàn</span>
        </div>
        <nav className="nav">
          <a className="nav-link" href="#journey">Journey</a>
          <a className="nav-link" href="#drills">Drills</a>
          <a className="nav-link" href="#pricing">Pricing</a>
          <a className="btn btn-primary" href="/app">Start trial</a>
        </nav>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="hero rv" aria-label="Hero">
      <div className="container hero-inner">
        <div className="hero-copy">
          <div className="logo-lockup">
            <span className="hanzi">多面</span>
            <span className="mark">DuōMiàn</span>
          </div>
          <h1>Every angle of Chinese, mastered</h1>
          <p className="lede">
            Learn Chinese the holistic way — meanings, characters, sounds, and grammar — woven into a single daily path.
          </p>
          <div className="cta-row">
            <a className="btn btn-primary btn-lg" href="/app">Start studying</a>
            <a className="btn btn-ghost" href="#pricing">See Pro</a>
          </div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hex3d">
            <div className="hex hex-a" />
            <div className="hex hex-b" />
            <div className="hex hex-c" />
          </div>
        </div>
      </div>
    </section>
  );
}

function StatsBar() {
  const stats = useMemo(
    () => ([
      { value: '997', label: 'meanings' },
      { value: '655', label: 'characters' },
      { value: '608', label: 'sounds' },
      { value: '237', label: 'grammar' },
    ]),
    []
  );
  return (
    <section className="stats rv" aria-label="Coverage stats">
      <div className="container">
        {stats.map((s, i) => (
          <div key={i} className="stat">
            <div className="value">{s.value}</div>
            <div className="label">{s.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Section({ id, eyebrow, title, children }) {
  return (
    <section id={id} className="section rv">
      <div className="container">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        {title && <h2>{title}</h2>}
        <div className="section-body">{children}</div>
      </div>
    </section>
  );
}

function ProblemCompare() {
  return (
    <Section id="problem" eyebrow="Why DuōMiàn" title="The problem with piecemeal learning">
      <div className="grid two">
        <div className="card">
          <h3 className="bad">Fragmented apps</h3>
          <ul className="bullets">
            <li>Meanings, characters, sounds, and grammar live apart</li>
            <li>No shared memory — progress doesn’t reinforce</li>
            <li>Weeks of effort drift without compounding</li>
          </ul>
        </div>
        <div className="card">
          <h3 className="good">A single learning surface</h3>
          <ul className="bullets">
            <li>Every exposure strengthens multiple skills</li>
            <li>Daily path balances review and discovery</li>
            <li>Confidence from connected understanding</li>
          </ul>
        </div>
      </div>
    </Section>
  );
}

function Journey() {
  const steps = [
    { t: 'Today’s path', d: 'A focused plan that fits your time.' },
    { t: 'Study drills', d: 'Reading, listening, and production — integrated.' },
    { t: 'Tea House · 云', d: 'Chat with Yun to practice and connect ideas.' },
    { t: 'Tales', d: 'Short stories that cement new language.' },
  ];
  return (
    <Section id="journey" eyebrow="Your journey" title="One daily flow, many angles">
      <ol className="journey">
        {steps.map((s, i) => (
          <li key={i}>
            <span className="step">{i + 1}</span>
            <div className="copy">
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Drills() {
  return (
    <Section id="drills" eyebrow="Study surface" title="Drills that build real skill">
      <div className="grid three">
        <div className="pill-card">
          <h3>Meanings</h3>
          <p>Learn words with example-rich context and spaced repetition.</p>
        </div>
        <div className="pill-card">
          <h3>Characters</h3>
          <p>Connect forms and parts — recognize at a glance.</p>
        </div>
        <div className="pill-card">
          <h3>Sounds</h3>
          <p>Ear-first: tone pairs, minimal pairs, and tone-sandhi patterns.</p>
        </div>
        <div className="pill-card">
          <h3>Grammar</h3>
          <p>Patterns you can feel — with examples you’ll actually use.</p>
        </div>
      </div>
    </Section>
  );
}

function Yun() {
  return (
    <Section id="yun" eyebrow="Conversation" title="Yun (云) · your tea house guide">
      <div className="grid two">
        <div className="card">
          <p>
            Practice naturally. Yun weaves new vocabulary and grammar into short, level-fit chats —
            always grounded in what you’ve studied.
          </p>
          <a className="btn btn-primary" href="/app">Start a chat in the app</a>
        </div>
        <div className="card visual yun" aria-hidden />
      </div>
    </Section>
  );
}

function Pricing() {
  return (
    <Section id="pricing" eyebrow="Pricing" title="HSK 1 is free. Pro is $12.99 a month.">
      <div className="pricing">
        <div className="price-card">
          <h3>Free</h3>
          <div className="price">$0</div>
          <ul className="bullets">
            <li>HSK 1 words, drills, and tales</li>
            <li>Today’s path</li>
            <li>No card to start</li>
          </ul>
          <a className="btn btn-primary" href="/app">Start studying</a>
        </div>
        <div className="price-card pro">
          <h3>Pro</h3>
          <div className="price">$12.99</div>
          <ul className="bullets">
            <li>Tea House with Yun</li>
            <li>Sentence Bloom</li>
            <li>HSK 2 and 3, including tales</li>
            <li>$99 a year if you prefer</li>
          </ul>
          <a className="btn btn-primary" href="/app">Start studying</a>
        </div>
      </div>
      <p className="disclaimer">
        Sign in for a 7-day Pro trial, no card. After that, keep Pro with Stripe — $12.99/month or $99/year. HSK 1 stays free.
      </p>
    </Section>
  );
}

function Creator() {
  return (
    <Section id="creator" eyebrow="The creator" title="Álvaro García">
      <div className="grid two">
        <div className="card">
          <p>
            I’m building DuōMiàn to make Chinese learning compound. Every drill and story should
            reinforce the others — so you feel progress stack day by day.
          </p>
          <div className="links">
            <a className="link" href="https://duomian.app" target="_blank" rel="noreferrer">duomian.app</a>
            <span className="sep">·</span>
            <a className="link" href="https://alvaroga.com" target="_blank" rel="noreferrer">alvaroga.com</a>
          </div>
        </div>
        <div className="card visual creator" aria-hidden />
      </div>
    </Section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="brand">
          <span className="hanzi">多面</span>
          <span className="mark">DuōMiàn</span>
        </div>
        <div className="foot-links">
          <a className="link" href="https://duomian.app" target="_blank" rel="noreferrer">duomian.app</a>
          <span className="sep">·</span>
          <a className="link" href="https://alvaroga.com" target="_blank" rel="noreferrer">alvaroga.com</a>
        </div>
        <a className="btn btn-primary" href="/app">Open the app</a>
      </div>
    </footer>
  );
}

export default function Landing() {
  useRevealObserver();
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = 'DuōMiàn 多面 — Every angle of Chinese, mastered';
      const meta = document.querySelector('meta[name=\"description\"]');
      const desc =
        '997 meanings · 655 characters · 608 sounds · 237 grammar — One daily flow, many angles.';
      if (meta) meta.setAttribute('content', desc);
    }
  }, []);
  return (
    <div id="landing">
      <TopBar />
      <Hero />
      <StatsBar />
      <ProblemCompare />
      <Journey />
      <Drills />
      <Yun />
      <Pricing />
      <Creator />
      <Footer />
    </div>
  );
}

