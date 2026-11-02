/* DuōMiàn waitlist page — ALL page copy lives here (one-file wording edits).
 * Every feature claim maps to code in the repo: radicals/components
 * (src/constants/radicals.js, Characters.jsx parts), component drills
 * (src/components/RadicalQuizCard.jsx), audio (api/_ai/tts.js, public/audio),
 * handwriting (src/minimal/WritingCard.jsx + hanzi-writer), spaced review
 * (src/utils/srs.js), HSK levels (src/data/vocab-hsk1/2/3.json). */
window.DUOMIAN_COPY = {
  lang: 'en',
  title: 'Duōmiàn 多面 — Stop memorizing Chinese characters. Start reading them.',
  metaDescription: 'Duōmiàn shows every character as the parts it’s made of. Coming soon — join the waitlist and be first in.',
  eyebrow: 'Coming soon',
  headline: 'Stop memorizing Chinese characters. Start reading them.',
  subhead: 'Learn Chinese by seeing how characters are built. Duōmiàn shows every character as the parts it’s made of — radicals and components with real meaning — so new characters stop looking like random strokes. We’re putting the finishing touches on it now. Be first in.',
  ctaButton: 'Join the waitlist',
  ctaBusy: 'Joining…',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@email.com',
  consentLabel: 'Email me when Duōmiàn opens. I can unsubscribe anytime.',
  success: 'You’re on the list. We’ll email you when Duōmiàn opens.',
  errorEmail: 'That email doesn’t look right. Check it and try again.',
  errorConsent: 'Tick the box so we can email you when Duōmiàn opens.',
  errorServer: 'Something went wrong. Please try again in a moment.',
  featuresTitle: 'A new way into Chinese',
  features: [
    { hz: '氵', title: 'Characters, taken apart', text: 'Each character is broken into the radicals and components it’s built from, each with its meaning.' },
    { hz: '认', title: 'Drills that train your eye', text: 'Practice spotting the parts until you can read a new character before anyone explains it.' },
    { hz: '听', title: 'Hear it right', text: 'Clear, natural Mandarin audio for every word and sentence.' },
    { hz: '写', title: 'Write it by hand', text: 'Stroke-by-stroke handwriting practice that builds muscle memory.' },
    { hz: '忆', title: 'Review at the right moment', text: 'Spaced review brings words back just before you’d forget them.' },
    { hz: '级', title: 'Follow the HSK path', text: 'Vocabulary organized by HSK level: levels 1–3, more coming.' },
  ],
  bottomTitle: 'Chinese gets easier once you can see the parts.',
  bottomText: 'Get in early.',
  followTitle: 'Follow us',
  followText: 'Short Chinese lessons on YouTube, news on LinkedIn.',
  shortsTitle: 'Latest Shorts',
  youtubeLabel: 'YouTube',
  youtubeUrl: 'https://www.youtube.com/@duomian',
  linkedinLabel: 'LinkedIn',
  linkedinUrl: 'https://www.linkedin.com/company/146927234/',
  // Shorts uploads playlist of channel UCy61UXXrm-0nYnDPBxiD5hw (auto-updates).
  shortsEmbedUrl: 'https://www.youtube-nocookie.com/embed/videoseries?list=UUSHy61UXXrm-0nYnDPBxiD5hw',
  // {email} renders as a mailto link to contactEmail.
  privacy: 'We’ll use your email only to tell you when Duōmiàn launches and to share launch news. Unsubscribe or ask us to delete it anytime at {email}.',
  contactEmail: 'hello@duomian.app',
  footer: '© 2026 Duōmiàn',
};
