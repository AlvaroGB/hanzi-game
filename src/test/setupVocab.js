// Load the full HSK 1–3 bank before any test module evaluates lookups that
// need HSK 2/3 ids. Top-level await so this finishes before test files import.
import { ensureFullVocab } from '../constants/vocabData.js';

function installMemoryLocalStorage() {
  const data = new Map();
  const storage = {
    get length() { return data.size; },
    key(index) { return [...data.keys()][index] ?? null; },
    getItem(key) {
      const k = String(key);
      return data.has(k) ? data.get(k) : null;
    },
    setItem(key, value) {
      data.set(String(key), String(value));
    },
    removeItem(key) {
      data.delete(String(key));
    },
    clear() {
      data.clear();
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true,
  });
}

if (typeof globalThis.localStorage === 'undefined'
  || typeof globalThis.localStorage.getItem !== 'function'
  || typeof globalThis.localStorage.setItem !== 'function') {
  installMemoryLocalStorage();
}

await ensureFullVocab();
