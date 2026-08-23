import BrandMark from '../minimal/BrandMark.jsx';

export default function Landing() {
  return (
    <div className="min-h-screen w-full bg-white text-neutral-900 dark:bg-[#14110c] dark:text-[#f3ecde]">
      <header className="mx-auto max-w-6xl px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandMark size={36} />
          <span className="font-semibold tracking-tight text-lg">DuōMiàn <span className="sr-only">—</span> <span aria-hidden="true">多面</span></span>
        </div>
        <nav className="hidden sm:flex items-center gap-4 text-sm">
          <a className="opacity-80 hover:opacity-100 transition" href="/privacy.html">Privacy</a>
          <span aria-hidden="true" className="opacity-30">·</span>
          <a className="opacity-80 hover:opacity-100 transition" href="/terms.html">Terms</a>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 pt-4 pb-16">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <p className="text-sm font-medium tracking-wide uppercase text-neutral-500 dark:text-neutral-400">Learn Chinese from all angles</p>
            <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight">
              Study smarter with spaced repetition, native audio, and sentence practice
            </h1>
            <p className="text-lg text-neutral-700 dark:text-neutral-300">
              DuōMiàn (多面) trains the six core skills — reading, listening, speaking, writing, tones, and recall — with honest spaced repetition and real audio. Content covers HSK 1–3.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <a
                href="/app"
                className="inline-flex items-center justify-center rounded-lg px-5 py-3 text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 transition font-semibold shadow-sm"
              >
                Start studying
              </a>
              <a
                href="https://duomian.app/"
                className="inline-flex items-center justify-center rounded-lg px-5 py-3 border border-neutral-300/70 dark:border-neutral-700/70 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition"
              >
                Learn more
              </a>
            </div>
            <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-neutral-700 dark:text-neutral-300">
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>Spaced repetition you can trust</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>Native audio across drills</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>Sentence practice built in</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>Six skills: reading, listening, speaking, writing, tones, recall</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>HSK 1–3 content coverage</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-600 dark:text-blue-400 mt-0.5">✓</span>
                <span>Free to use</span>
              </li>
            </ul>
          </div>
          <div className="relative">
            <div className="aspect-[4/3] rounded-2xl border border-neutral-300/60 dark:border-neutral-700/60 overflow-hidden shadow-xl bg-gradient-to-br from-neutral-50 to-neutral-100 dark:from-neutral-900 dark:to-neutral-800">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                  <BrandMark size={96} />
                  <p className="text-neutral-600 dark:text-neutral-400 text-center px-8">
                    Train recall, reading, listening, speaking, tones, and writing — then see your progress grow every day.
                  </p>
                </div>
              </div>
            </div>
            <p className="sr-only">
              Preview of DuōMiàn study surfaces. Press “Start studying” to open the app.
            </p>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-6 pb-10">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-neutral-600 dark:text-neutral-400">
          <p>© {new Date().getFullYear()} Álvaro García</p>
          <div className="flex items-center gap-3">
            <a className="opacity-80 hover:opacity-100 transition" href="/privacy.html">Privacy</a>
            <span aria-hidden="true" className="opacity-30">·</span>
            <a className="opacity-80 hover:opacity-100 transition" href="/terms.html">Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

