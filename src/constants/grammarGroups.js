// ── Grammar rule subgroups (pedagogical, not HSK level) ─────────────────────
// HSK is a difficulty/unlock gate. These groups are how a rule *works* in Chinese
// so the inventory can section neatly (Sentence core, Questions, Aspect…).
//
// Assignments are by rule `id` from hskGrammar.js. Particles / prepositions use
// their own kind-level groups via grammarGroupFor({ grammarType }).

/** @typedef {{ id: string, label: string, labelEs: string, blurb: string, blurbEs: string, order: number }} GrammarGroupMeta */

/** @type {GrammarGroupMeta[]} */
export const GRAMMAR_GROUPS = [
  {
    id: 'sentence-core',
    order: 10,
    label: 'Sentence core',
    labelEs: 'Núcleo de la frase',
    blurb: 'Who does what — the skeleton of a Chinese sentence',
    blurbEs: 'Quién hace qué — el esqueleto de una frase china',
  },
  {
    id: 'questions',
    order: 20,
    label: 'Questions',
    labelEs: 'Preguntas',
    blurb: 'Yes/no, open questions, and soft checks',
    blurbEs: 'Sí/no, preguntas abiertas y comprobaciones suaves',
  },
  {
    id: 'negation',
    order: 30,
    label: 'Saying no',
    labelEs: 'Negación',
    blurb: '不, 没, 别 and softer denials',
    blurbEs: '不, 没, 别 y negaciones más suaves',
  },
  {
    id: 'quantity',
    order: 40,
    label: 'Numbers & counting',
    labelEs: 'Números y contadores',
    blurb: 'Counting words, money, age, amounts',
    blurbEs: 'Clasificadores, dinero, edad y cantidades',
  },
  {
    id: 'time-place',
    order: 50,
    label: 'Time & place',
    labelEs: 'Tiempo y lugar',
    blurb: 'When and where slot in before the verb',
    blurbEs: 'Cuándo y dónde van delante del verbo',
  },
  {
    id: 'description',
    order: 60,
    label: 'Describing & owning',
    labelEs: 'Describir y poseer',
    blurb: '的 / 地 and how nouns get described',
    blurbEs: '的 / 地 y cómo se describen los nombres',
  },
  {
    id: 'aspect',
    order: 70,
    label: 'Done, doing, ever',
    labelEs: 'Hecho, en curso, alguna vez',
    blurb: '了 · 着 · 过 · 在 — how actions sit in time',
    blurbEs: '了 · 着 · 过 · 在 — cómo se sitúan las acciones en el tiempo',
  },
  {
    id: 'degree',
    order: 80,
    label: 'Degree & comparison',
    labelEs: 'Grado y comparación',
    blurb: 'How much, how extreme, A vs B',
    blurbEs: 'Cuánto, qué tan extremo, A frente a B',
  },
  {
    id: 'modals',
    order: 90,
    label: 'Can, want, should',
    labelEs: 'Poder, querer, deber',
    blurb: 'Intention, ability, permission, frequency',
    blurbEs: 'Intención, capacidad, permiso y frecuencia',
  },
  {
    id: 'complements',
    order: 100,
    label: 'Result & direction',
    labelEs: 'Resultado y dirección',
    blurb: 'Finish-words, toward me / away, separable verbs',
    blurbEs: 'Palabras de resultado, hacia mí / lejos, verbos separables',
  },
  {
    id: 'focus',
    order: 110,
    label: 'Spotlight & fate',
    labelEs: 'Enfoque y destino',
    blurb: '把, 被, 是…的, 给 — what happens to what',
    blurbEs: '把, 被, 是…的, 给 — qué le ocurre a qué',
  },
  {
    id: 'linking',
    order: 120,
    label: 'Linking ideas',
    labelEs: 'Enlazar ideas',
    blurb: 'If, because, although, sequence, alternatives',
    blurbEs: 'Si, porque, aunque, secuencia y alternativas',
  },
  {
    id: 'softening',
    order: 130,
    label: 'Soften & suggest',
    labelEs: 'Suavizar y sugerir',
    blurb: 'Please, 吧, 一下, verb reduplication',
    blurbEs: 'Por favor, 吧, 一下 y reduplicación verbal',
  },
  {
    id: 'particles',
    order: 140,
    label: 'Particles',
    labelEs: 'Partículas',
    blurb: 'Small sentence-final and structural particles',
    blurbEs: 'Partículas finales y estructurales',
  },
  {
    id: 'prepositions',
    order: 150,
    label: 'Coverbs & prepositions',
    labelEs: 'Coverbos y preposiciones',
    blurb: '在, 从, 给… — relations before the main verb',
    blurbEs: '在, 从, 给… — relaciones delante del verbo principal',
  },
  {
    id: 'other',
    order: 999,
    label: 'Other',
    labelEs: 'Otros',
    blurb: 'Patterns not yet filed under a topic',
    blurbEs: 'Patrones aún sin tema',
  },
];

const GROUP_BY_ID = Object.fromEntries(GRAMMAR_GROUPS.map((g) => [g.id, g]));

/**
 * HSK topic rule id → pedagogical group.
 * Keep in lockstep with hskGrammar.js ids (see grammarGroups.test.js).
 */
export const HSK_RULE_GROUP = {
  // Sentence core
  svo_order: 'sentence-core',
  shi_identity: 'sentence-core',
  hen_adjective: 'sentence-core',
  you_have: 'sentence-core',
  you_exist: 'sentence-core',
  jiao_name: 'sentence-core',
  he_nouns: 'sentence-core',
  ye_also: 'sentence-core',
  dou_all: 'sentence-core',

  // Questions
  yes_no_ma: 'questions',
  question_words: 'questions',
  ne_followup: 'questions',
  zenmeyang: 'questions',
  zenme_how: 'questions',
  a_not_a: 'questions',
  haishi_or: 'questions',
  ji_how_many: 'questions',
  duo_degree: 'questions',
  shenme_dou: 'questions',

  // Negation
  bu_negation: 'negation',
  meiyou_past: 'negation',
  bie_dont: 'negation',
  bu_tai: 'negation',
  le_not_anymore: 'negation',
  not_even_one: 'negation',

  // Numbers & counting
  measure_words: 'quantity',
  liang_vs_er: 'quantity',
  money_kuai: 'quantity',
  age_sui: 'quantity',
  yixie_some: 'quantity',
  mei_every: 'quantity',
  di_ordinal: 'quantity',
  ban_half: 'quantity',
  youde_some: 'quantity',

  // Time & place
  time_before_verb: 'time-place',
  zai_location: 'time-place',
  clock_time: 'time-place',
  dates_weekdays: 'time-place',
  yiqian_yihou: 'time-place',
  qu_lai_go: 'time-place',
  de_shihou: 'time-place',
  cong_dao: 'time-place',
  li_distance: 'time-place',
  gangcai_just: 'time-place',
  yizhi_always: 'time-place',
  frequency_adverbs: 'time-place',

  // Describing & owning
  de_possession: 'description',
  de_relative: 'description',
  close_possession: 'description',
  structural_de: 'description',
  de_manner: 'description',
  adj_redup: 'description',

  // Aspect
  le_change: 'aspect',
  progressive_zai: 'aspect',
  guo_experience: 'aspect',
  zhe_state: 'aspect',
  yijing_already: 'aspect',
  kuai_le_about_to: 'aspect',
  qilai_xiaqu: 'aspect',
  zai_again: 'aspect',
  you_again: 'aspect',
  duration_after: 'aspect',

  // Degree & comparison
  comparison_bi: 'degree',
  tai_le: 'degree',
  geng_even: 'degree',
  zui_most: 'degree',
  youdian_a_bit: 'degree',
  zhen_really: 'degree',
  name_zheme: 'degree',
  yue_lai_yue: 'degree',
  gen_yiyang: 'degree',
  meiyou_compare: 'degree',

  // Modals / intent
  modal_xiang_yao: 'modals',
  modal_neng_keyi_hui: 'modals',
  yinggai_should: 'modals',
  hai_still: 'modals',
  hao_easy: 'modals',

  // Result & direction
  result_wan_hao: 'complements',
  result_jian_dao: 'complements',
  result_dong: 'complements',
  potential_bu_de: 'complements',
  direction_lai_qu: 'complements',
  separable_verbs: 'complements',
  degree_de: 'complements',
  kanqilai: 'complements',
  xiang_toward: 'complements',

  // Spotlight & fate
  ba_disposal: 'focus',
  bei_passive: 'focus',
  shi_de_focus: 'focus',
  gei_for: 'focus',

  // Linking ideas
  ruguo_jiu: 'linking',
  suiran_danshi: 'linking',
  yinwei_suoyi: 'linking',
  budan_erqie: 'linking',
  zhiyao_jiu: 'linking',
  zhiyou_cai: 'linking',
  chule_except: 'linking',
  weile_purpose: 'linking',
  lian_dong: 'linking',
  yi_bian: 'linking',
  you_you: 'linking',
  cai_vs_jiu: 'linking',
  xian_zai_sequence: 'linking',
  huozhe_or: 'linking',

  // Soften & suggest
  qing_please: 'softening',
  ba_suggestion: 'softening',
  yixia_brief: 'softening',
  verb_redup: 'softening',
  yiqi_together: 'softening',
};

/**
 * @param {string} groupId
 * @returns {GrammarGroupMeta}
 */
export function getGrammarGroup(groupId) {
  return GROUP_BY_ID[groupId] || GROUP_BY_ID.other;
}

/**
 * Resolve pedagogical group for any grammar inventory entry.
 * @param {{ id?: string, group?: string, raw?: { id?: string, group?: string } }} rule
 * @param {'hsk'|'particle'|'preposition'|string} [grammarType]
 * @returns {string} group id
 */
export function grammarGroupIdFor(rule, grammarType = 'hsk') {
  if (rule?.group && GROUP_BY_ID[rule.group]) return rule.group;
  if (rule?.raw?.group && GROUP_BY_ID[rule.raw.group]) return rule.raw.group;
  if (grammarType === 'particle') return 'particles';
  if (grammarType === 'preposition') return 'prepositions';
  const id = rule?.id || rule?.raw?.id;
  // HSK SRS ids are often `hsk_${id}`
  const bare = typeof id === 'string' && id.startsWith('hsk_') ? id.slice(4) : id;
  if (bare && HSK_RULE_GROUP[bare]) return HSK_RULE_GROUP[bare];
  return 'other';
}

/**
 * Localized label/blurb for a group.
 * @param {string} groupId
 * @param {'en'|'spanish'|string} [lang]
 */
export function grammarGroupLabels(groupId, lang = 'en') {
  const g = getGrammarGroup(groupId);
  const es = lang === 'spanish' || lang === 'es';
  return {
    id: g.id,
    label: es ? g.labelEs : g.label,
    blurb: es ? g.blurbEs : g.blurb,
    order: g.order,
  };
}

/**
 * Stamp `group` onto each HSK rule object (mutates; call once at module load).
 * @param {Array<{ id: string, group?: string }>} rules
 */
export function attachGrammarGroups(rules) {
  if (!Array.isArray(rules)) return rules;
  for (const r of rules) {
    if (!r || r.group) continue;
    r.group = HSK_RULE_GROUP[r.id] || 'other';
  }
  return rules;
}

/**
 * Partition rules into ordered sections for UI.
 * @param {Array<{ group?: string, id?: string }>} rules
 * @param {'en'|'spanish'|string} [lang]
 * @returns {Array<{ id: string, label: string, blurb: string, rules: typeof rules }>}
 */
export function groupGrammarRules(rules, lang = 'en') {
  const buckets = new Map();
  for (const r of rules || []) {
    const gid = grammarGroupIdFor(r, r.grammarType || 'hsk');
    if (!buckets.has(gid)) buckets.set(gid, []);
    buckets.get(gid).push(r);
  }
  return GRAMMAR_GROUPS
    .filter((g) => buckets.has(g.id))
    .sort((a, b) => a.order - b.order)
    .map((g) => {
      const labels = grammarGroupLabels(g.id, lang);
      return {
        id: g.id,
        label: labels.label,
        blurb: labels.blurb,
        rules: buckets.get(g.id),
      };
    });
}
