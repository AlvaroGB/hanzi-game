import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const loadJson = async (relPath) => JSON.parse(
  await readFile(path.join(rootDir, relPath), 'utf8')
);

const vocab = await loadJson('src/hsk-vocabulary.json');
const exampleSentences = await loadJson('src/example-sentences.json');
const NON_LITERAL_TYPES = new Set([
  'particle',
  'measure word',
  'pronoun',
  'preposition',
  'conjunction',
  'modal verb',
  'number',
  'localizer',
]);

const normalize = (text = '') => String(text)
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9ñ\s/]/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const SPANISH_STOPWORDS = new Set([
  'a', 'al', 'algo', 'alla', 'alli', 'con', 'de', 'del', 'el', 'ella', 'ellas', 'ellos', 'en',
  'es', 'esa', 'ese', 'eso', 'esta', 'este', 'esto', 'hay', 'la', 'las', 'lo', 'los', 'mas',
  'mi', 'mio', 'mia', 'mis', 'muy', 'no', 'para', 'por', 'que', 'se', 'su', 'sus', 'te', 'tu',
  'un', 'una', 'uno', 'unos', 'unas', 'ya', 'yo',
]);

const STEM_SUFFIXES = [
  'imientos', 'amiento', 'imientos', 'aciones', 'adoras', 'adores', 'ancias', 'logias',
  'mente', 'amientos', 'imiento', 'adoras', 'adores', 'ancias', 'ismos', 'istas',
  'aremos', 'eremos', 'iremos', 'arian', 'erian', 'irian', 'abamos', 'iamos',
  'ando', 'iendo', 'ados', 'adas', 'idos', 'idas', 'aron', 'eron', 'aban', 'aran',
  'aran', 'asen', 'iesen', 'aria', 'eria', 'iria', 'aste', 'iste', 'amos', 'emos',
  'imos', 'ado', 'ada', 'ido', 'ida', 'oso', 'osa', 'osos', 'osas', 'ico', 'ica',
  'icos', 'icas', 'ivo', 'iva', 'ivos', 'ivas', 'ar', 'er', 'ir', 'es', 'as', 'os',
  'is', 's', 'o', 'a',
];

const stemToken = (token = '') => {
  let current = normalize(token);
  if (!current || SPANISH_STOPWORDS.has(current)) return '';
  for (const suffix of STEM_SUFFIXES) {
    if (current.length - suffix.length < 3) continue;
    if (current.endsWith(suffix)) {
      current = current.slice(0, -suffix.length);
      break;
    }
  }
  return current.length >= 3 ? current : '';
};

const tokenizeToStems = (text = '') => normalize(text)
  .split(/\s+/)
  .map(stemToken)
  .filter(Boolean);

const stripClitic = (token = '') => String(token)
  .replace(/(melo|mela|melos|melas|telo|tela|telos|telas|selo|sela|selos|selas)$/i, '')
  .replace(/(me|te|se|nos|os|lo|la|los|las|le|les)$/i, '');

const consonantSkeleton = (token = '') => normalize(stripClitic(token))
  .replace(/[aeiouáéíóúü]/gi, '')
  .trim();

const tokenizeToSkeletons = (text = '') => normalize(text)
  .split(/\s+/)
  .map((token) => consonantSkeleton(token))
  .filter((token) => token.length >= 3);

const getGlossVariants = (word) => {
  const raw = String(word.displaySpanish || word.spanish || word.english || '');
  return raw
    .split(/[;,/]/)
    .map((part) => normalize(part))
    .filter(Boolean);
};

const rows = [];

const hasMultipleGlosses = (text = '') => {
  const value = String(text || '').trim();
  if (!value) return false;
  return /[;,/]/.test(value);
};

const isMetaGloss = (text = '') => /^(particula|partícula|clasificador|prefijo|sufijo|marcador|\[)/i.test(normalize(text));

for (const word of vocab) {
  const examples = Array.isArray(exampleSentences[word.id]) ? exampleSentences[word.id] : [];
  const rawGloss = String(word.displaySpanish || word.spanish || word.english || '');
  const variants = getGlossVariants(word);

  if (hasMultipleGlosses(rawGloss)) {
    rows.push({
      id: word.id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      type: word.type || '',
      hsk: word.hsk || '',
      gloss: rawGloss,
      issue: 'multiple_glosses_on_card',
      examples: examples.slice(0, 2).map((example) => example.spanish || example.es || example.en || example.english || example.zh || ''),
    });
    continue;
  }

  if (NON_LITERAL_TYPES.has(word.type) || isMetaGloss(rawGloss)) {
    continue;
  }

  if (!variants.length || !examples.length) continue;

  const spanishExamples = examples
    .map((example) => String(example.spanish || example.es || ''))
    .filter(Boolean);

  if (!spanishExamples.length) {
    rows.push({
      id: word.id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      type: word.type || '',
      hsk: word.hsk || '',
      gloss: word.displaySpanish || word.spanish || word.english || '',
      issue: 'missing_spanish_examples',
      examples: examples.slice(0, 2).map((example) => example.en || example.english || example.zh || ''),
    });
    continue;
  }

  const normalizedExamples = spanishExamples.map(normalize);
  const exampleStemSet = new Set(
    normalizedExamples.flatMap((example) => tokenizeToStems(example))
  );
  const exampleSkeletonSet = new Set(
    normalizedExamples.flatMap((example) => tokenizeToSkeletons(example))
  );
  const hasAlignedExample = variants.some((variant) => {
    if (normalizedExamples.some((example) => example.includes(variant))) return true;
    const glossStems = tokenizeToStems(variant);
    if (glossStems.some((stem) => exampleStemSet.has(stem))) return true;
    const glossSkeletons = tokenizeToSkeletons(variant);
    return glossSkeletons.some((skeleton) => exampleSkeletonSet.has(skeleton));
  });

  if (!hasAlignedExample) {
    rows.push({
      id: word.id,
      hanzi: word.hanzi,
      pinyin: word.pinyin,
      type: word.type || '',
      hsk: word.hsk || '',
      gloss: word.displaySpanish || word.spanish || word.english || '',
      issue: 'gloss_not_reflected_in_examples',
      examples: spanishExamples.slice(0, 2),
    });
  }
}

const summary = rows.reduce((acc, row) => {
  acc.total += 1;
  acc.byIssue[row.issue] = (acc.byIssue[row.issue] || 0) + 1;
  acc.byHsk[row.hsk] = (acc.byHsk[row.hsk] || 0) + 1;
  return acc;
}, { total: 0, byIssue: {}, byHsk: {} });

console.log(JSON.stringify({
  scanned: vocab.length,
  flagged: summary.total,
  byIssue: summary.byIssue,
  byHsk: summary.byHsk,
  sample: rows.slice(0, 120),
}, null, 2));
