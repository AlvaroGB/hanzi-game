#!/usr/bin/env node
/**
 * Classify verbs as transitive (vt), intransitive (vi), or both (vt/vi).
 * Uses a curated seed list + heuristic analysis of example sentences.
 * Outputs a patched hsk-vocabulary.json with transitivity field on all verbs.
 */
import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const vocabPath = resolve(__dirname, '../src/hsk-vocabulary.json');
const sentencesPath = resolve(__dirname, '../src/example-sentences.json');

const vocab = JSON.parse(readFileSync(vocabPath, 'utf-8'));
const sentences = JSON.parse(readFileSync(sentencesPath, 'utf-8'));

// ── Curated seed lists (linguistically verified) ──

// Clearly transitive: require a direct object
const SEED_VT = new Set([
  '吃', '喝', '看', '买', '写', '读', '说', '做', '穿', '送', '教', '打', '放', '拿',
  '修', '换', '选', '借', '卖', '开_open', '关_close', '洗', '找', '带', '用', '问',
  '告诉', '知道', '觉得', '认为', '希望', '需要', '相信', '了解', '理解', '发现',
  '解决', '介绍', '准备', '接', '拉', '推', '扔', '切', '拍', '抓', '摸', '按',
  '挂', '擦', '抱', '举', '搬', '寄', '存', '改', '造', '建', '种_plant', '养',
  '收', '画', '弹', '唱', '念', '背_recite', '翻译', '记得', '忘', '想_miss',
  '爱', '喜欢', '讨厌', '害怕', '担心', '麻烦', '感谢', '帮助', '帮',
  '保护', '影响', '提高', '降低', '增加', '减少', '表示', '代表',
  '包括', '包含', '比较', '参加', '使用', '利用', '经过', '通过_pass',
  '完成', '组织', '管理', '检查', '研究', '讨论', '考虑', '决定',
  '支持', '反对', '同意', '接受', '拒绝', '放弃', '获得', '赢',
  '花_spend', '付', '挣', '存_save', '浪费', '节约', '吸引',
  '安排', '通知', '邀请', '请_invite', '陪', '照顾', '欺负',
  '批评', '表扬', '鼓励', '教育', '培养', '训练',
  '回答', '解释', '证明', '报道_report_v',
  '打扫', '整理', '保持', '坚持',
  '代替', '适合', '满足', '感动',
  '播出', '录', '拍_shoot',
  '申请', '填', '签', '盖_stamp',
  '收费', '付款',
  '评价_evaluate', '确定', '估计',
  '提醒', '建议_suggest', '要求_demand',
  '包_wrap', '装_install', '修理',
  '还_return', '借_borrow', '借_lend',
  '点_order', '叫_call', '叫_order',
  '打_hit', '打_play',
  '找到', '看见', '听见', '听到',
  '认识', '见', '遇到', '碰到',
  '留', '丢', '藏',
]);

// Clearly intransitive: do NOT take a direct object
const SEED_VI = new Set([
  '来', '去', '跑', '飞', '坐_sit', '站', '走', '死', '睡', '哭', '笑',
  '游泳', '跳', '起床', '上班', '下班', '出发', '到达', '出现', '消失',
  '发生', '存在', '变化_change_v', '成长', '成功_succeed',
  '失败_fail', '毕业', '休息', '散步', '旅游', '游览',
  '进去', '出来', '回来', '回去', '上来', '下来', '过来', '过去_go_over',
  '起来', '下去', '上去',
  '生气', '着急', '放心', '伤心', '难过',
  '结婚', '离婚', '分手',
  '加班', '迟到', '请假',
  '打工', '工作', '生活_live', '聊天',
  '吵架', '打架', '合作',
  '排队', '等_wait', '停',
  '跑步', '散步', '旅行',
  '点头', '摇头', '咳嗽', '打喷嚏',
  '道歉', '告别', '见面',
  '毕业', '入学', '开学',
  '落', '倒_fall', '摔',
  '醒', '睡着', '睡觉',
  '打球', '考试_take_exam', '看病', '吃饭', '喝水', '说话',
  '唱歌', '跳舞', '画画', '写字', '读书',
  '开车', '骑车', '坐车', '下车', '上车',
  '洗澡', '刷牙', '化妆',
]);

// Both transitive and intransitive depending on context
const SEED_VTVI = new Set([
  '学', '听', '走_walk', '跳_jump', '唱_sing',
  '玩', '练习', '复习', '预习', '学习',
  '开始', '结束_end_v', '继续',
  '变_change', '变成',
  '比', '像', '属于',
  '想_think', '想_want',
  '让_let', '叫_let',
  '经历', '感受',
  '赢_win', '输',
  '答应_respond', '答应_promise',
  '发展', '进步',
  '改变', '提高_improve',
  '参观', '访问',
  '称_weigh', '量',
  '得到', '回到', '关上', '下课',
]);

// ── Heuristic classification for non-seeded verbs ──

// Separable verbs (verb-object compounds) are intransitive (object is built-in)
const SEPARABLE_SUFFIXES = [
  '饭', '觉', '步', '班', '假', '架', '队', '头', '泳', '天', '歌', '舞',
  '画', '字', '书', '车', '澡', '牙', '妆', '球', '试', '病', '水', '话',
  '忙', '名', '路', '网', '信', '琴', '戏', '课', '学', '业', '梦',
];

function isSeparableVerb(hanzi) {
  if (hanzi.length < 2) return false;
  const lastChar = hanzi[hanzi.length - 1];
  return SEPARABLE_SUFFIXES.includes(lastChar);
}

// Build vocab lookup for sentence analysis
const vocabById = {};
vocab.forEach(v => { vocabById[v.id] = v; });

function classifyVerb(entry) {
  const { id, hanzi, english } = entry;

  // Check seed lists first
  if (SEED_VT.has(id) || SEED_VT.has(hanzi)) return 'vt';
  if (SEED_VI.has(id) || SEED_VI.has(hanzi)) return 'vi';
  if (SEED_VTVI.has(id) || SEED_VTVI.has(hanzi)) return 'vt/vi';

  // Separable verbs → intransitive
  if (isSeparableVerb(hanzi)) return 'vi';

  // English heuristics
  const en = english.toLowerCase();

  // "to be X" / "to become X" → typically intransitive
  if (/^to (be |become |get |seem |feel |look |appear |remain |stay )/.test(en)) return 'vi';

  // "to go/come/run/walk/arrive/depart" → intransitive motion
  if (/^to (go|come|run|walk|arrive|depart|leave|return|enter|exit|fall|rise|sit|stand|lie|stay|wait|rest|sleep|die|live|grow|happen|occur|exist)(\s|$)/.test(en)) return 'vi';

  // "to V something" pattern or common transitive indicators
  if (/^to (eat|drink|read|write|buy|sell|make|give|take|put|hold|carry|bring|send|teach|learn|use|find|get|have|want|need|like|love|hate|see|hear|know|think|believe|understand|remember|forget|tell|ask|answer|help|show|change|break|fix|build|create|destroy|open|close|turn|move|cut|hit|pull|push|throw|catch|choose|pick|fill|pay|spend|save|waste|keep|add|reduce|raise|improve|protect|support|accept|refuse|include|contain|organize|manage|check|control|develop|discuss|consider|decide|determine|solve|prevent|avoid|cause|prove|explain|describe|compare|connect|separate|combine|replace|exchange|share|offer|provide|receive|produce|publish|record|broadcast|download|collect|express|represent|suggest|recommend|require|demand|allow|forbid|force|encourage|praise|criticize|invite|introduce|arrange|prepare|install|repair|clean|decorate|design|paint|draw|plant|raise|feed|pour|wrap|pack|steal|borrow|lend|rent|reserve|book|cancel|delay|postpone)(\s|$)/.test(en)) return 'vt';

  // If English has "(sth)" or "(sb)" → transitive
  if (/\(s[bt]\)/.test(en) || /\(something\)/.test(en) || /\(someone\)/.test(en)) return 'vt';

  // Default: check example sentences
  // If verb appears mid-sentence followed by content words → likely transitive
  const sents = sentences[id] || [];
  let hasObject = false;
  let endsAlone = false;

  for (const sent of sents) {
    const zh = sent.zh.replace(/[。？！，、；：""''（）…—]/g, '');
    const idx = zh.indexOf(hanzi);
    if (idx < 0) continue;
    const after = zh.slice(idx + hanzi.length);
    if (after.length === 0 || /^[了过着吗呢吧的]?$/.test(after)) {
      endsAlone = true;
    } else if (after.length > 0 && !/^[了过着]/.test(after)) {
      hasObject = true;
    }
  }

  if (hasObject && endsAlone) return 'vt/vi';
  if (hasObject) return 'vt';
  if (endsAlone) return 'vi';

  // Final fallback: most Chinese verbs are transitive
  return 'vt';
}

// ── Run classification ──

const verbs = vocab.filter(v => v.type === 'verb');
console.log(`Found ${verbs.length} verbs to classify`);

const counts = { vt: 0, vi: 0, 'vt/vi': 0 };
const results = {};

for (const v of verbs) {
  const t = classifyVerb(v);
  results[v.id] = t;
  counts[t]++;
}

console.log('Classification counts:', counts);

// ── Apply to vocabulary JSON ──

let modified = 0;
for (const entry of vocab) {
  if (entry.type === 'verb' && results[entry.id]) {
    entry.transitivity = results[entry.id];
    modified++;
  }
}

console.log(`Modified ${modified} entries`);
writeFileSync(vocabPath, JSON.stringify(vocab, null, 2) + '\n', 'utf-8');
console.log('Written to', vocabPath);

// ── Show some samples for review ──
console.log('\n=== Sample classifications ===');
const samples = verbs.slice(0, 30);
for (const v of samples) {
  console.log(`  ${v.hanzi.padEnd(6)} ${results[v.id].padEnd(5)} ${v.english}`);
}
