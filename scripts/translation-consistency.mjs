import fs from 'fs';
const vocab = JSON.parse(fs.readFileSync('src/hsk-vocabulary.json','utf8'));
const ex = JSON.parse(fs.readFileSync('src/example-sentences.json','utf8'));

// irregular verb / noun stem map (present/base -> set of surface forms to also accept)
const IRREG = {
  'go':['went','gone','going','goes'],'see':['saw','seen','seeing','sees'],
  'hear':['heard','hearing','hears'],'eat':['ate','eaten','eating','eats'],
  'buy':['bought','buying','buys'],'think':['thought','thinking','thinks'],
  'take':['took','taken','taking','takes'],'make':['made','making','makes'],
  'get':['got','gotten','getting','gets'],'give':['gave','given','giving','gives'],
  'come':['came','coming','comes'],'know':['knew','known','knowing','knows'],
  'say':['said','saying','says'],'tell':['told','telling','tells'],
  'find':['found','finding','finds'],'leave':['left','leaving','leaves'],
  'feel':['felt','feeling','feels'],'meet':['met','meeting','meets'],
  'sit':['sat','sitting','sits'],'stand':['stood','standing','stands'],
  'run':['ran','running','runs'],'write':['wrote','written','writing','writes'],
  'read':['reading','reads'],'drink':['drank','drunk','drinking','drinks'],
  'sleep':['slept','sleeping','sleeps'],'speak':['spoke','spoken','speaking','speaks'],
  'wear':['wore','worn','wearing','wears'],'sell':['sold','selling','sells'],
  'send':['sent','sending','sends'],'pay':['paid','paying','pays'],
  'be':['am','is','are','was','were','been','being'],'have':['has','had','having'],
  'do':['does','did','done','doing'],'child':['children'],'person':['people'],
  'foot':['feet'],'tooth':['teeth'],'man':['men'],'woman':['women'],
  'wash':['washed','washing','washes'],'rise':['rose','risen','rising','rises'],
  'become':['became','becoming','becomes'],'begin':['began','begun','beginning','begins'],
  'bring':['brought','bringing','brings'],'teach':['taught','teaching','teaches'],
  'catch':['caught','catching','catches'],'fly':['flew','flown','flying','flies'],
  'fall':['fell','fallen','falling','falls'],'lose':['lost','losing','loses'],
  'win':['won','winning','wins'],'wake':['woke','woken','waking','wakes'],
};

// function-word glosses we DON'T expect to surface literally in example translations
const FUNCTION_RE = /\b(particle|interrogative|measure word|classifier|prefix|suffix|preposition|conjunction|aspect|modal|exclamation|onomatopoeia|used to|indicates?|marks?|structural)\b/i;

function tokens(s){
  return s.toLowerCase().replace(/[^a-z'\s-]/g,' ').split(/\s+/).filter(Boolean);
}
const STOP = new Set(['to','a','an','the','of','for','in','on','at','be','being','sth','sb','someone','something','s','or','and','one','very','etc','do','does','did']);

// build search forms for a content word
function forms(w){
  const out = new Set([w]);
  if(IRREG[w]) IRREG[w].forEach(f=>out.add(f));
  // regular endings
  out.add(w+'s'); out.add(w+'ing'); out.add(w+'ed');
  if(w.endsWith('e')){ out.add(w+'d'); out.add(w.slice(0,-1)+'ing'); }
  if(w.endsWith('y')){ out.add(w.slice(0,-1)+'ies'); out.add(w.slice(0,-1)+'ied'); }
  // also map plural/3rd-person/past surface back: accept stem prefix match >=5 chars
  return out;
}

const flags = [];
for(const v of vocab){
  const sents = ex[v.id] || ex[v.hanzi];
  if(!sents || !sents.length) continue;
  const gloss = (v.english||'');
  if(FUNCTION_RE.test(gloss)) continue; // exception: function words
  // split gloss into alternative senses
  const alts = gloss.split(/[;\/]/).map(s=>s.replace(/\([^)]*\)/g,' ').trim()).filter(Boolean);
  // content words across all alts
  let glossWords = [];
  for(const a of alts) glossWords.push(...tokens(a).filter(w=>!STOP.has(w)));
  glossWords = [...new Set(glossWords)];
  if(!glossWords.length) continue;
  const enAll = sents.map(s=>(s.en||'').toLowerCase()).join('  ||  ');
  const enToks = new Set(tokens(enAll));
  // a gloss word is "present" if any of its forms appears, OR a 5+char stem-prefix overlaps an example token
  function present(w){
    for(const f of forms(w)) if(enToks.has(f)) return true;
    if(w.length>=5){ for(const t of enToks){ if(t.startsWith(w.slice(0,5))||w.startsWith(t.slice(0,5))) return true; } }
    return false;
  }
  const missing = glossWords.filter(w=>!present(w));
  // flag only if EVERY gloss content word is missing (i.e., the headword sense never appears in any example)
  if(missing.length===glossWords.length){
    flags.push({id:v.id, hanzi:v.hanzi, hsk:v.hsk, type:v.type, english:gloss,
      ens: sents.map(s=>s.en)});
  }
}
flags.sort((a,b)=> (a.hsk-b.hsk) || a.hanzi.localeCompare(b.hanzi));
console.log('TOTAL FLAGGED:', flags.length, '/', Object.keys(ex).length);
const byHsk={}; flags.forEach(f=>byHsk[f.hsk]=(byHsk[f.hsk]||0)+1);
console.log('by HSK:', JSON.stringify(byHsk));
fs.writeFileSync('/tmp/flags.json', JSON.stringify(flags,null,2));
console.log('--- first 40 (HSK 0/1) ---');
for(const f of flags.slice(0,40)){
  console.log(`\n[${f.hsk}] ${f.hanzi} (${f.type}) = "${f.english}"`);
  f.ens.forEach(e=>console.log('   · '+e));
}
