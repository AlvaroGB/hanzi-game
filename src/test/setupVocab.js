// Load the full HSK 1–3 bank before any test module evaluates lookups that
// need HSK 2/3 ids. Top-level await so this finishes before test files import.
import { ensureFullVocab } from '../constants/vocabData.js';

await ensureFullVocab();
