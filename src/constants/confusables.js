// ── Confusable Hanzi Pairs ──
// Characters that look eerily similar and are easily confused.
// Bidirectional: if A confuses with B, then B confuses with A.

import { VOCAB_BY_ID } from './vocabData.js';
import { CHAR_BY_GLYPH } from './charFrequency.js';
import RADICAL_DEFS from './radicals.js';
import { CONFUSABLE_GLOSS } from './confusableGlosses.js';

// Radical / component form → short meaning (氵 water, 扌 hand, …).
const RADICAL_GLOSS = (() => {
  const m = Object.create(null);
  for (const def of Object.values(RADICAL_DEFS || {})) {
    if (!def?.meaning) continue;
    const gloss = String(def.meaning).split(/\s*\/\s*/)[0].trim();
    if (!gloss) continue;
    if (def.hz && !m[def.hz]) m[def.hz] = gloss;
    if (def.form && !m[def.form]) m[def.form] = gloss;
  }
  return m;
})();

// Traditional → simplified for gloss inheritance (pair foils often use trad forms).
const TRAD_TO_SIMP = {
  辦: '办', 貝: '贝', 見: '见', 會: '会', 車: '车', 東: '东', 遲: '迟', 達: '达',
  貸: '贷', 賃: '赁', 風: '风', 膚: '肤', 劇: '剧', 慮: '虑', 專: '专', 複: '复',
  復: '复', 綱: '纲', 網: '网', 構: '构', 鈎: '钩', 鉱: '矿', 穀: '谷', 殻: '壳',
  裏: '里', 畫: '画', 書: '书', 晝: '昼', 來: '来', 夾: '夹', 銀: '银', 輪: '轮',
  輸: '输', 侖: '仑', 論: '论', 諭: '谕', 鳥: '鸟', 烏: '乌', 業: '业', 熱: '热',
  勝: '胜', 騰: '腾', 師: '师', 帥: '帅', 順: '顺', 須: '须', 訴: '诉', 態: '态',
  義: '义', 條: '条', 後: '后', 戶: '户', 氷: '冰', 撥: '拨', 潑: '泼', 橫: '横',
  澤: '泽', 繹: '绎', 還: '还', 區: '区', 虛: '虚', 質: '质', 環: '环', 壞: '坏',
  萬: '万', 點: '点', 時: '时', 國: '国', 對: '对', 開: '开', 關: '关', 長: '长',
  門: '门', 問: '问', 間: '间', 電: '电', 話: '话', 說: '说', 讀: '读', 語: '语',
  錢: '钱', 馬: '马', 龍: '龙', 魚: '鱼', 麗: '丽', 黃: '黄', 頁: '页', 飛: '飞',
  敵: '敌', 產: '产', 與: '与', 雲: '云', 體: '体', 髮: '发', 賣: '卖', 買: '买',
};

// Lazy single-char english index so look-alike enrichment stays O(foils), not
// O(vocab × foils) on every card build.
let _vocabEnCacheKey = null;
let _vocabEnByHanzi = null;
function singleCharEnglishMap(vocabById) {
  if (!vocabById) return null;
  if (_vocabEnCacheKey === vocabById && _vocabEnByHanzi) return _vocabEnByHanzi;
  const m = Object.create(null);
  for (const v of Object.values(vocabById)) {
    if (!v?.hanzi || [...v.hanzi].length !== 1 || !v.english || m[v.hanzi]) continue;
    m[v.hanzi] = String(v.english).split(/[,;]/)[0].trim() || null;
  }
  _vocabEnCacheKey = vocabById;
  _vocabEnByHanzi = m;
  return m;
}

/**
 * Best available English gloss for a single character (look-alike foils, tooltips).
 * Order: HSK vocab → frequency-map gloss → radical meaning → trad→simp inherit
 * → curated confusable gloss table. Returns null only when nothing known.
 */
export function charEnglish(ch, vocabById = VOCAB_BY_ID) {
  if (!ch) return null;
  const fromVocab = singleCharEnglishMap(vocabById)?.[ch];
  if (fromVocab) return fromVocab;
  const freq = CHAR_BY_GLYPH[ch]?.gloss;
  if (freq) return String(freq).split(/[,;]/)[0].trim() || null;
  if (RADICAL_GLOSS[ch]) return RADICAL_GLOSS[ch];
  const simp = TRAD_TO_SIMP[ch];
  if (simp && simp !== ch) {
    const via = charEnglish(simp, vocabById);
    if (via) return via;
  }
  if (CONFUSABLE_GLOSS[ch]) return CONFUSABLE_GLOSS[ch];
  return null;
}

const CONFUSABLE_PAIRS = [
  ['暧','暖'],['爱','受'],['爱','爰'],['哀','丧'],['哀','衰'],['哀','衷'],
  ['卬','卯'],['卬','卵'],['昂','昴'],['卬','印'],['奥','粤'],
  ['拔','拨'],['犮','发'],['犮','友'],['白','臼'],['白','日'],
  ['辦','辨'],['棒','捧'],['貝','見'],['贝','见'],['孛','字'],
  ['倍','陪'],['闭','团'],['比','此'],['匕','七'],['便','使'],
  ['卞','下'],['釆','采'],['氷','水'],['冫','氵'],['氷','永'],
  ['撥','潑'],['部','陪'],['仓','仑'],
  ['曾','會'],['查','香'],['查','杏'],['查','杳'],['茶','萘'],['茶','荼'],
  ['差','着'],['蹅','踏'],['产','严'],['搀','馋'],['厂','广'],
  ['撤','撒'],['车','东'],['車','東'],['尘','尖'],['臣','巨'],
  ['乘','乖'],['成','戊'],['成','戌'],['成','戍'],['成','戎'],['成','戒'],['成','戉'],
  ['丞','承'],['遲','達'],['斥','斤'],['赤','亦'],['宠','庞'],['充','㐬'],
  ['筹','等'],['抽','押'],['踹','揣'],['船','航'],['囱','囟'],
  ['春','奉'],['春','拳'],['春','券'],['伺','何'],['刺','剌'],
  ['朿','柬'],['朿','束'],['匆','勿'],['怱','忽'],
  ['代','付'],['貸','賃'],['待','侍'],['歹','夕'],['旦','亘'],['丹','凡'],
  ['担','坦'],['丹','舟'],['刀','万'],['登','癸'],
  ['敌','故'],['底','厎'],['氐','氏'],['低','底'],['堤','提'],['典','曲'],
  ['吊','巾'],['吊','市'],['刁','习'],['刁','匀'],['刁','勺'],
  ['東','果'],['东','乐'],['東','束'],['度','席'],['段','叚'],
  ['盾','质'],['朵','殳'],['厄','危'],['厄','卮'],['恩','思'],
  ['发','友'],['凡','舟'],['方','万'],['匚','匸'],
  ['夆','奉'],['夆','圣'],['奉','拳'],['奉','券'],['奉','圣'],
  ['風','虱'],['丰','手'],['缶','击'],['巿','市'],['父','交'],
  ['复','夏'],['甫','再'],['膚','劇'],['膚','慮'],['夫','天'],
  ['膚','虚'],['夫','夭'],['尃','專'],['複','復'],
  ['感','惑'],['干','千'],['干','于'],['甘','廿'],['綱','網'],
  ['冈','区'],['冈','凶'],['戈','弋'],['戈','戋'],['亘','宣'],
  ['艮','良'],['艮','民'],['根','桹'],['更','吏'],['更','史'],
  ['廾','丌'],['廾','开'],['宫','官'],['構','横'],['冓','黄'],
  ['鈎','鉱'],['佝','何'],['股','服'],['穀','殻'],
  ['叧','另'],['叧','召'],['瓜','爪'],['夬','央'],['怪','怿'],
  ['拐','招'],['贯','贵'],['鬼','兔'],['裹','裏'],
  ['亥','玄'],['宜','冝'],['和','知'],['合','谷'],['黑','熏'],
  ['狠','狼'],['亨','享'],['侯','候'],['侯','倏'],['侯','條'],
  ['後','俊'],['候','倏'],['候','條'],['戶','尸'],['乎','平'],['呼','吁'],
  ['畫','書'],['書','晝'],['畫','晝'],
  ['坏','环'],['奂','免'],['奂','兔'],['奂','央'],['幻','幼'],
  ['皇','星'],['肓','盲'],['回','囙'],['回','叵'],
  ['徽','微'],['徽','徵'],['或','戉'],
  ['集','售'],['集','隼'],['即','既'],['吉','古'],['季','李'],['季','孝'],
  ['己','巳'],['己','已'],['几','兀'],['基','赛'],['基','棊'],
  ['甲','申'],['甲','田'],['岬','岫'],['甲','由'],
  ['家','冡'],['佳','往'],['家','冢'],['佳','住'],
  ['夹','来'],['夾','來'],['柬','束'],['监','临'],['坚','紧'],
  ['洚','泽'],['绛','绎'],['角','甩'],['角','甬'],['角','用'],
  ['孑','孓'],['孑','子'],['戒','戎'],['戒','戊'],['戒','戌'],['戒','戍'],
  ['晋','普'],['金','全'],['巾','市'],['今','令'],['睛','晴'],
  ['井','开'],['兢','兟'],['竞','竟'],['冋','同'],
  ['臼','日'],['臼','曰'],['酒','洒'],['究','穷'],
  ['劇','慮'],['具','其'],['句','旬'],['卷','巷'],['掘','堀'],['孓','子'],
  ['可','司'],['科','料'],['珢','琅'],['库','厍'],['困','因'],['困','闲'],
  ['篮','蓝'],['鋃','銀'],['埌','垠'],
  ['羸','蠃'],['羸','赢'],['肋','助'],['耒','末'],['耒','未'],
  ['离','禽'],['吏','史'],['李','孝'],['历','厉'],['良','民'],
  ['梁','粱'],['聊','卿'],['撂','摞'],['另','召'],['六','穴'],
  ['卢','尸'],['卢','户'],['慮','虚'],['卵','卯'],
  ['輪','輸'],['侖','俞'],['惀','愉'],['論','諭'],['抡','抢'],
  ['毛','乇'],['矛','予'],['卯','印'],['没','沿'],['冡','冢'],
  ['冖','宀'],['泌','沁'],['宀','亠'],['眠','眼'],
  ['免','兔'],['免','央'],['灭','灾'],['乜','也'],['皿','血'],
  ['各','名'],['末','未'],['目','自'],['母','毋'],
  ['奈','宗'],['萘','荼'],['奈','柰'],['内','禸'],['内','闪'],
  ['年','书'],['鳥','烏'],['鸟','乌'],['牜','扌'],['牛','午'],
  ['侬','依'],['女','攵'],['女','夂'],
  ['菐','業'],['亓','元'],['千','于'],['亲','幸'],['亲','辛'],
  ['庆','厌'],['酋','酉'],['区','凶'],['拳','券'],
  ['犭','豸'],['寉','隺'],['却','卸'],['缺','却'],['缺','卸'],
  ['冉','再'],['熱','熟'],['人','入'],['壬','王'],['日','曰'],
  ['戎','戊'],['戎','戌'],['戎','戍'],['戎','戉'],['禸','闪'],
  ['⺼','月'],['丧','衰'],['丧','衷'],
  ['佘','余'],['沈','沉'],['申','田'],['申','由'],
  ['勝','騰'],['石','右'],['时','肘'],['士','土'],['礻','衤'],
  ['豕','㒸'],['矢','先'],['矢','夭'],['失','矢'],['失','先'],['失','夭'],
  ['师','帅'],['師','帥'],['售','隼'],['受','爰'],
  ['戍','戊'],['戍','戌'],['戍','戉'],
  ['畫','晝'],['倏','條'],['書','晝'],
  ['耍','要'],['甩','用'],['衰','衷'],['水','永'],['順','須'],['巳','已'],
  ['訴','訢'],['素','索'],['遂','逐'],['攵','夂'],
  ['羍','辛'],['羍','幸'],['它','宅'],['態','熊'],['体','休'],
  ['田','由'],['天','无'],['天','夭'],['廷','延'],['蜓','蜒'],
  ['兔','央'],['托','拖'],['王','玉'],['㓁','兀'],['往','住'],
  ['尢','冘'],['尢','尤'],['未','朱'],['微','徵'],['危','卮'],
  ['我','找'],['无','夭'],['戊','戌'],['兀','冘'],['戊','戉'],
  ['㐅','乂'],['习','匀'],['西','酉'],['咸','或'],['咸','戉'],
  ['香','杏'],['香','杳'],['乡','幺'],['辛','幸'],['杏','杳'],['戌','戉'],
  ['压','庄'],['昜','易'],['冶','治'],['義','羲'],['因','闲'],
  ['匀','勺'],['暂','哲'],['住','隹'],
  // 日/目/口 group
  ['日','目'],['口','日'],['口','目'],
  // 大/太/天/夫 group (大 itself was missing)
  ['大','太'],['大','天'],['大','夫'],
  // 木/本/末/未/术 group
  ['木','本'],['木','末'],['木','未'],['木','术'],
  ['本','末'],['本','未'],
  // 少/小
  ['少','小'],
  // 月/用
  ['月','用'],
  // 力/刀
  ['力','刀'],
  // 又/友
  ['又','友'],
  // 工/土/士
  ['工','土'],['工','士'],
  // 们/门
  ['们','门'],
  // 星 group
  ['星','是'],['星','晶'],['星','昆'],
  // ── High-frequency HSK 1–3 look-alike words (both foils are single-char vocab) ──
  ['很','跟'],['妈','吗'],['买','卖'],['人','大'],['白','百'],['办','为'],
  ['几','九'],['话','活'],['完','元'],['玩','完'],['左','右'],['多','名'],
  ['错','借'],['热','熟'],['哪','那'],['还','坏'],['块','快'],['牛','生'],
  ['睡','谁'],['谁','准'],['真','直'],['两','雨'],['唱','喝'],['喝','渴'],
  ['坐','座'],['面','而'],
  // ── More HSK 1–3 near-twins (both halves are on the char-frequency map, so the
  // Characters detail sheet can surface them). Rule of thumb applied here: the two
  // glyphs must share the *body* (phonetic) with only a thin radical swap, or be
  // silhouette twins. Sharing only a radical is not enough.
  // 戋 body: money/line/shallow family
  ['钱','线'],
  // 青 body
  ['请','清'],['请','情'],['请','晴'],['清','情'],['清','晴'],['情','晴'],['睛','精'],
  // same enclosure, only the inside changes
  ['问','间'],['问','闻'],['间','闻'],['阴','阳'],['团','困'],['因','园'],
  // 辶 with near-identical insides (井/斤, 元/云)
  ['进','近'],['远','运'],
  // identical body, thin left radical swapped (讠/纟/钅/氵/车)
  ['记','纪'],['计','订'],['计','讨'],['订','讨'],['计','汁'],
  ['经','轻'],['续','读'],['钟','种'],
  // 弋 body
  ['试','式'],['式','武'],
  // 寺 body
  ['特','持'],['待','持'],['待','特'],
  // 也 / 巴 body
  ['他','她'],['他','地'],['她','地'],['吧','把'],
  // 艮 body
  ['根','很'],['根','跟'],
  // 夬 body
  ['决','快'],['决','块'],
  // 佥 body
  ['脸','检'],['脸','验'],['检','险'],
  // near-identical bodies on the same frame (反/及, 反/及 on 木, 寸/才 on 木)
  ['反','及'],['板','极'],['村','材'],
  // 心 as component, rearranged or one stroke apart
  ['忙','忘'],['息','思'],['心','必'],
  // one glyph is the other plus a radical or a stroke
  ['内','肉'],['第','弟'],['城','成'],['响','向'],['哥','歌'],['到','倒'],
  ['象','像'],['分','份'],['值','直'],['想','相'],['你','您'],['价','介'],
  ['主','住'],['主','注'],['早','草'],['药','约'],['先','洗'],['支','技'],
  ['争','净'],['亿','化'],['仅','仍'],['力','办'],['平','苹'],['菜','采'],['各','客'],
  // silhouette twins
  ['考','老'],['并','开'],['关','兴'],['觉','学'],['学','字'],['处','外'],
  ['客','容'],['半','羊'],['米','来'],['手','毛'],['看','着'],['校','较'],
  ['累','果'],['汤','场'],['顺','须'],['明','朋'],['昨','作'],['堂','常'],
  ['位','住'],['马','妈'],['马','吗'],
];

// ── Build bidirectional map: char → Set<confusable chars> ──
export const CONFUSABLE_MAP = new Map();
for (const [a, b] of CONFUSABLE_PAIRS) {
  if (!CONFUSABLE_MAP.has(a)) CONFUSABLE_MAP.set(a, new Set());
  if (!CONFUSABLE_MAP.has(b)) CONFUSABLE_MAP.set(b, new Set());
  CONFUSABLE_MAP.get(a).add(b);
  CONFUSABLE_MAP.get(b).add(a);
}

// ── Pinyin lookup for common confusable chars (non-HSK chars that appear in pairs) ──
const CHAR_PINYIN = {
  '臼':'jiù','曰':'yuē','爰':'yuán','衰':'shuāi','衷':'zhōng','卬':'áng','卯':'mǎo','卵':'luǎn',
  '昴':'mǎo','粤':'yuè','犮':'bá','辦':'bàn','辨':'biàn','貝':'bèi','見':'jiàn','孛':'bèi',
  '匕':'bǐ','卞':'biàn','釆':'biàn','采':'cǎi','氷':'bīng','冫':'bīng','氵':'shuǐ','撥':'bō',
  '潑':'pō','仓':'cāng','仑':'lún','曾':'céng','會':'huì','杏':'xìng','杳':'yǎo','萘':'nài',
  '荼':'tú','蹅':'chǎ','馋':'chán','搀':'chān','車':'chē','東':'dōng','戊':'wù','戌':'xū',
  '戍':'shù','戎':'róng','戒':'jiè','戉':'yuè','丞':'chéng','承':'chéng','遲':'chí','達':'dá',
  '斥':'chì','斤':'jīn','赤':'chì','亦':'yì','庞':'páng','㐬':'liú','抽':'chōu','押':'yā',
  '揣':'chuāi','踹':'chuài','囱':'cōng','囟':'xìn','伺':'sì','剌':'lá','刺':'cì','朿':'cì',
  '柬':'jiǎn','束':'shù','匆':'cōng','勿':'wù','怱':'cōng','忽':'hū','貸':'dài','賃':'lìn',
  '待':'dài','侍':'shì','歹':'dǎi','夕':'xī','旦':'dàn','亘':'gèn','丹':'dān','凡':'fán',
  '舟':'zhōu','登':'dēng','癸':'guǐ','敌':'dí','故':'gù','厎':'dǐ','氐':'dī','氏':'shì',
  '堤':'dī','提':'tí','典':'diǎn','曲':'qū','巾':'jīn','市':'shì','刁':'diāo','匀':'yún',
  '勺':'sháo','果':'guǒ','乐':'lè','叚':'jiǎ','殳':'shū','厄':'è','危':'wēi',
  '卮':'zhī','恩':'ēn','思':'sī','匚':'fāng','匸':'xì','夆':'féng','奉':'fèng','圣':'shèng',
  '拳':'quán','券':'quàn','風':'fēng','虱':'shī','丰':'fēng','缶':'fǒu','击':'jī','巿':'fú',
  '甫':'fǔ','膚':'fū','劇':'jù','慮':'lǜ','夭':'yāo','尃':'fū','專':'zhuān','複':'fù',
  '復':'fù','惑':'huò','廿':'niàn','綱':'gāng','網':'wǎng','凶':'xiōng','戈':'gē','弋':'yì',
  '戋':'jiān','宣':'xuān','艮':'gèn','良':'liáng','民':'mín','桹':'láng','吏':'lì',
  '史':'shǐ','廾':'gǒng','丌':'jī','構':'gòu','横':'héng','冓':'gòu','黄':'huáng','鈎':'gōu',
  '鉱':'kuàng','佝':'gōu','穀':'gǔ','殻':'ké','叧':'guǎ','瓜':'guā','爪':'zhǎo','夬':'guài',
  '央':'yāng','怿':'yì','贯':'guàn','贵':'guì','裹':'guǒ','裏':'lǐ','亥':'hài','玄':'xuán',
  '冝':'yí','熏':'xūn','狠':'hěn','狼':'láng','亨':'hēng','享':'xiǎng','侯':'hóu','候':'hòu',
  '倏':'shū','條':'tiáo','後':'hòu','俊':'jùn','戶':'hù','尸':'shī','乎':'hū','吁':'xū',
  '畫':'huà','書':'shū','晝':'zhòu','坏':'huài','环':'huán','奂':'huàn','幻':'huàn','幼':'yòu',
  '皇':'huáng','星':'xīng','肓':'huāng','盲':'máng','囙':'yīn','叵':'pǒ','徽':'huī','微':'wēi',
  '徵':'zhēng','隼':'sǔn','即':'jí','既':'jì','吉':'jí','古':'gǔ','季':'jì','李':'lǐ','孝':'xiào',
  '己':'jǐ','巳':'sì','已':'yǐ','兀':'wù','棊':'qí','申':'shēn','田':'tián','岬':'jiǎ','岫':'xiù',
  '冡':'méng','冢':'zhǒng','隹':'zhuī','紧':'jǐn','洚':'jiàng','泽':'zé','绛':'jiàng',
  '绎':'yì','甩':'shuǎi','甬':'yǒng','孑':'jié','孓':'jué','晋':'jìn','普':'pǔ','全':'quán',
  '令':'lìng','睛':'jīng','晴':'qíng','兢':'jīng','兟':'shēn','竞':'jìng','竟':'jìng','冋':'jiōng',
  '酒':'jiǔ','洒':'sǎ','究':'jiū','穷':'qióng','具':'jù','其':'qí','句':'jù','旬':'xún',
  '卷':'juǎn','巷':'xiàng','掘':'jué','堀':'kū','可':'kě','司':'sī','科':'kē','料':'liào',
  '珢':'yín','琅':'láng','库':'kù','厍':'shè','困':'kùn','因':'yīn','闲':'xián','篮':'lán',
  '蓝':'lán','鋃':'láng','銀':'yín','埌':'làng','垠':'yín','羸':'léi','蠃':'luǒ','赢':'yíng',
  '肋':'lèi','助':'zhù','耒':'lěi','末':'mò','未':'wèi','禽':'qín','梁':'liáng','粱':'liáng',
  '聊':'liáo','卿':'qīng','撂':'liào','摞':'luò','另':'lìng','召':'zhào','穴':'xué','卢':'lú',
  '輪':'lún','輸':'shū','侖':'lún','俞':'yú','惀':'lún','愉':'yú','論':'lùn','諭':'yù',
  '抡':'lún','抢':'qiǎng','毛':'máo','乇':'tuō','矛':'máo','予':'yǔ','印':'yìn',
  '冖':'mì','宀':'mián','亠':'tóu','泌':'mì','沁':'qìn','眠':'mián','眼':'yǎn','灭':'miè',
  '灾':'zāi','乜':'miē','皿':'mǐn','血':'xuè','名':'míng','目':'mù','自':'zì','母':'mǔ',
  '毋':'wú','宗':'zōng','柰':'nài','禸':'róu','闪':'shǎn','鳥':'niǎo','烏':'wū','鸟':'niǎo',
  '乌':'wū','牜':'niú','扌':'shǒu','牛':'niú','午':'wǔ','侬':'nóng','依':'yī','攵':'pū','夂':'zhǐ',
  '菐':'pú','業':'yè','亓':'qí','元':'yuán','辛':'xīn','幸':'xìng','厌':'yàn','酋':'qiú',
  '酉':'yǒu','犭':'quǎn','豸':'zhì','寉':'hè','隺':'hè','卸':'xiè','缺':'quē','冉':'rǎn',
  '再':'zài','熱':'rè','熟':'shú','壬':'rén','王':'wáng','⺼':'ròu','月':'yuè',
  '佘':'shé','余':'yú','沈':'shěn','沉':'chén','勝':'shèng','騰':'téng','右':'yòu','肘':'zhǒu',
  '士':'shì','土':'tǔ','礻':'shì','衤':'yī','豕':'shǐ','㒸':'suì','矢':'shǐ','先':'xiān',
  '失':'shī','帅':'shuài','售':'shòu','耍':'shuǎ','要':'yào','順':'shùn','須':'xū','訴':'sù',
  '訢':'xīn','素':'sù','索':'suǒ','遂':'suì','逐':'zhú','羍':'dá','它':'tā','宅':'zhái',
  '態':'tài','熊':'xióng','体':'tǐ','休':'xiū','廷':'tíng','延':'yán','蜓':'tíng','蜒':'yán',
  '托':'tuō','拖':'tuō','玉':'yù','㓁':'wān','往':'wǎng','住':'zhù','尢':'wāng','冘':'yín',
  '尤':'yóu','朱':'zhū','我':'wǒ','找':'zhǎo','乂':'yì','㐅':'wǔ','咸':'xián',
  '幺':'yāo','昜':'yáng','易':'yì','冶':'yě','治':'zhì','義':'yì','羲':'xī','暂':'zàn','哲':'zhé',
  '晶':'jīng','昆':'kūn',
  // ── HSK 1–3 near-twin foils that have no single-character vocab entry ──
  '清':'qīng','情':'qíng','精':'jīng','阳':'yáng','园':'yuán','运':'yùn','纪':'jì',
  '计':'jì','讨':'tǎo','汁':'zhī','经':'jīng','续':'xù','式':'shì','武':'wǔ',
  '特':'tè','持':'chí','决':'jué','检':'jiǎn','验':'yàn','险':'xiǎn','反':'fǎn',
  '及':'jí','极':'jí','材':'cái','息':'xī','必':'bì','弟':'dì','哥':'gē',
  '象':'xiàng','相':'xiāng','价':'jià','介':'jiè','主':'zhǔ','注':'zhù','技':'jì',
  '净':'jìng','苹':'píng','客':'kè','兴':'xìng','觉':'jué','处':'chù','容':'róng',
  '校':'xiào','顺':'shùn','须':'xū','明':'míng','朋':'péng','昨':'zuó','作':'zuò',
  '堂':'táng',
  // ── Fallback readings for map chars that had no reading from vocab or above ──
  // (pronunciation-only entries so look-alike tooltips don't render bare glyphs)
  '暧':'ài','暖':'nuǎn','哀':'āi','丧':'sàng','昂':'áng','奥':'ào','拔':'bá','拨':'bō',
  '友':'yǒu','捧':'pěng','贝':'bèi','倍':'bèi','陪':'péi','闭':'bì','便':'biàn','永':'yǒng',
  '踏':'tà','产':'chǎn','严':'yán','广':'guǎng','撤':'chè','撒':'sā','尘':'chén','尖':'jiān',
  '臣':'chén','巨':'jù','乘':'chéng','乖':'guāi','宠':'chǒng','充':'chōng','筹':'chóu','航':'háng',
  '春':'chūn','何':'hé','担':'dān','坦':'tǎn','吊':'diào','习':'xí','席':'xí','盾':'dùn',
  '质':'zhì','朵':'duǒ','方':'fāng','父':'fù','复':'fù','夏':'xià','夫':'fū','虚':'xū',
  '感':'gǎn','甘':'gān','冈':'gāng','根':'gēn','宫':'gōng','官':'guān','股':'gǔ','服':'fú',
  '怪':'guài','拐':'guǎi','招':'zhāo','鬼':'guǐ','兔':'tù','宜':'yí','知':'zhī','谷':'gǔ',
  '呼':'hū','免':'miǎn','基':'jī','甲':'jiǎ','佳':'jiā','夹':'jiā','夾':'jiā','來':'lái',
  '监':'jiān','临':'lín','坚':'jiān','今':'jīn','井':'jǐng','历':'lì','厉':'lì','户':'hù',
  '沿':'yán','奈':'nài','庆':'qìng','入':'rù','石':'shí','师':'shī','師':'shī','帥':'shuài',
  '无':'wú','乡':'xiāng','庄':'zhuāng','木':'mù','术':'shù','工':'gōng',
};

// True when a single character sits in the confusable map (has at least one look-alike).
// Same bar the Look-alikes / Match-twins render gates need before they can build a card.
export function hasConfusableLookAlike(hanzi) {
  if (!hanzi || [...hanzi].length !== 1) return false;
  const confSet = CONFUSABLE_MAP.get(hanzi);
  return !!(confSet && confSet.size > 0);
}

// Picker readiness for Look-alikes / Match twins: at least one studied word is a
// single character with a curated look-alike. Uses the live vocab bank (HSK levels
// already loaded into VOCAB_BY_ID). Shared by drills.js `requiresReady` so the
// picker never launches into an empty session.
export function lookAlikesReady(studiedSet) {
  if (!studiedSet || studiedSet.size === 0) return false;
  for (const id of studiedSet) {
    const w = VOCAB_BY_ID[id];
    if (w && hasConfusableLookAlike(w.hanzi)) return true;
  }
  return false;
}

// For a vocab word, get confusable info per character (enriched with pinyin/english).
// English is resolved for non-HSK foils too (frequency map, radicals, confusable
// gloss table) so Look-alikes / Match-twins never show a bare glyph with no meaning.
export function getConfusablesForWord(hanzi, vocabById) {
  const result = [];
  const seen = new Set();
  for (const ch of hanzi) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    const confSet = CONFUSABLE_MAP.get(ch);
    if (confSet && confSet.size > 0) {
      const enriched = [...confSet].map(cf => {
        // Vocab match: id for confusedWith analytics + preferred pinyin/english.
        // Sub-character / non-HSK foils keep id:null but still get py + en when known.
        let pinyin = null, english = null, id = null;
        if (vocabById) {
          for (const v of Object.values(vocabById)) {
            if (v.hanzi === cf) {
              pinyin = v.pinyin;
              english = v.english?.split(/[,;]/)[0]?.trim() || null;
              id = v.id;
              break;
            }
          }
        }
        if (!pinyin && CHAR_PINYIN[cf]) pinyin = CHAR_PINYIN[cf];
        if (!pinyin && CHAR_BY_GLYPH[cf]?.pinyin) pinyin = CHAR_BY_GLYPH[cf].pinyin;
        if (!english) english = charEnglish(cf, vocabById);
        return { char: cf, pinyin, english, id };
      });
      result.push({ char: ch, confusables: enriched });
    }
  }
  return result;
}
