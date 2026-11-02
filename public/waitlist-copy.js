/* DuōMiàn waitlist page — ALL page copy lives here (one-file wording edits).
 * Every feature claim maps to code in the repo: radicals/components
 * (src/constants/radicals.js, Characters.jsx parts), component drills
 * (src/components/RadicalQuizCard.jsx), audio (api/_ai/tts.js, public/audio),
 * handwriting (src/minimal/WritingCard.jsx + hanzi-writer), spaced review
 * (src/utils/srs.js), HSK levels (src/data/vocab-hsk1/2/3.json). */
window.DUOMIAN_COPY = {
  lang: 'en',
  title: 'DuōMiàn 多面 — A new way to learn Chinese. Join the waitlist.',
  metaDescription: 'DuōMiàn teaches Chinese characters through the parts they are built from. Launching soon — join the waitlist and get in first.',
  eyebrow: 'Launching soon',
  headline: 'Learn Chinese by seeing what every character is made of.',
  subhead: 'DuōMiàn is a new way to learn Chinese. Every character is broken into the parts that give it meaning, you drill until you spot them on sight, and spaced review locks them in. We’re putting the finishing touches on it — be first in.',
  ctaButton: 'Join the waitlist',
  ctaBusy: 'Joining…',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  consentLabel: 'Email me when DuōMiàn launches. I’ve read the privacy note below.',
  success: 'You’re on the list. We’ll email you the moment DuōMiàn opens.',
  errorEmail: 'That email doesn’t look right. Check it and try again.',
  errorConsent: 'Tick the box so we can email you about the launch.',
  errorServer: 'Something went wrong on our side. Please try again in a minute.',
  featuresTitle: 'What’s inside',
  features: [
    { hz: '氵', title: 'See the parts', text: 'Characters are built from radicals and components that carry meaning — 氵 water, 灬 fire — so new characters make sense instead of being memorized blind.' },
    { hz: '认', title: 'Drills that train your eye', text: 'Component drills teach you to spot a shared part and recall the characters that contain it.' },
    { hz: '听', title: 'Hear it right', text: 'Natural Mandarin audio, so tones and sounds go in with every word you learn.' },
    { hz: '写', title: 'Write it by hand', text: 'Stroke-by-stroke handwriting practice in the correct stroke order.' },
    { hz: '忆', title: 'Review at the right moment', text: 'Spaced repetition brings each word back just before you would forget it.' },
    { hz: '级', title: 'A clear path through HSK 1–3', text: 'Vocabulary organized by official HSK level, from your first word to HSK 3.' },
  ],
  bottomTitle: 'Be first in.',
  bottomText: 'Join the waitlist and we’ll tell you the day DuōMiàn opens.',
  followTitle: 'Follow us',
  followText: 'Bite-sized Chinese Shorts from the DuōMiàn channel, while we finish the app.',
  shortsTitle: 'Latest DuōMiàn Shorts',
  youtubeLabel: 'YouTube',
  youtubeUrl: 'https://www.youtube.com/@duomian',
  linkedinLabel: 'LinkedIn',
  linkedinUrl: 'https://www.linkedin.com/company/146927234/',
  // Shorts uploads playlist of channel UCy61UXXrm-0nYnDPBxiD5hw (auto-updates).
  shortsEmbedUrl: 'https://www.youtube-nocookie.com/embed/videoseries?list=UUSHy61UXXrm-0nYnDPBxiD5hw',
  privacy: 'Privacy: we use your email only to tell you when DuōMiàn opens and to send launch news. Data controller: Álvaro García (DuōMiàn), {email}. Unsubscribe or ask us to delete your email anytime by writing to {email}.',
  contactEmail: 'hello@duomian.app',
  footer: '© 2026 DuōMiàn',
};
