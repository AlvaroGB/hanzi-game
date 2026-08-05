import { chromium } from 'playwright';
const OUT='/private/tmp/claude-501/-Users-alvaro-hanzi-game/ae78a3a8-b374-4169-a808-029b6ff623a7/scratchpad';

// QA automation NEVER touches a deployed environment. An agent-driven browser on
// a real signed-in production session once wiped an account's entire study
// history, so the base URL is validated up front and the run aborts rather than
// pointing anywhere but the local dev server. See AGENTS.md.
const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:5189/';
const assertLocalBaseUrl = (raw) => {
  let host;
  try { host = new URL(raw).hostname.toLowerCase(); }
  catch { throw new Error(`QA base URL is not a valid URL: ${raw}`); }
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1'
    || host === '[::1]' || host.endsWith('.localhost');
  if (!local) {
    throw new Error(
      `Refusing to run QA automation against "${raw}". localhost/127.0.0.1 only — see AGENTS.md.`,
    );
  }
  return raw;
};
assertLocalBaseUrl(BASE_URL);

const b = await chromium.launch();

async function run(lang, vp, tag, titles) {
  const ctx = await b.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const errs=[], netfail=[];
  p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
  p.on('pageerror', e=>errs.push('PAGEERROR: '+e.message));
  p.on('requestfailed', r=>netfail.push(`${r.failure()?.errorText} ${r.url()}`));
  p.on('response', r=>{ if(r.status()>=400) netfail.push(`HTTP ${r.status()} ${r.url()}`); });
  await p.addInitScript((L)=>{ try{ localStorage.clear();
    localStorage.setItem('hanzi_onboarded','1');
    localStorage.setItem('hanzi_words_studied','700');
    localStorage.setItem('hanzi_ui_language',L);
    const s=JSON.stringify({version:7,srsMap:{},stats:{gamesPlayed:0,timePlayed:0},hskLevels:[1],timestamp:Date.now()});
    localStorage.setItem('hanziSamurai_save_guest',s); localStorage.setItem('hanziSamurai_save',s);}catch{} }, lang);
  await p.goto(BASE_URL, { waitUntil:'domcontentloaded' });
  await p.waitForTimeout(3500);
  let tab = p.getByRole('tab', { name: /^(Grammar|Reglas)/ }).first();
  if (!(await tab.isVisible().catch(()=>false))) {
    const more = p.getByRole('tab', { name: /More/ }).first();
    if (await more.isVisible().catch(()=>false)) { await more.click(); await p.waitForTimeout(500);
      await p.getByRole('dialog').locator('button').filter({hasText:/Grammar|Reglas/}).first().click(); }
  } else { await tab.scrollIntoViewIfNeeded().catch(()=>{}); await tab.click(); }
  await p.waitForTimeout(1200);
  console.log(`\n##### ${tag} (${lang}, ${vp.width}x${vp.height}) #####`);
  for (const t of titles) {
    const chip = p.locator('.mn-grammar-chip').filter({ hasText: t }).first();
    if (!(await chip.count())) { console.log(`  !! chip not found: ${t}`); continue; }
    await chip.scrollIntoViewIfNeeded(); await chip.click(); await p.waitForTimeout(500);
    const d = p.locator('.mn-grammar-detail');
    const box = await d.boundingBox();
    const m = await d.evaluate(el => {
      const card = el.querySelector('.mn-card-lg');
      const cs = getComputedStyle(el);
      return { scrollH: el.scrollHeight, clientH: el.clientHeight, overflowY: cs.overflowY,
               cardH: card?.scrollHeight, cardW: card?.scrollWidth, clientW: el.clientWidth,
               hOverflow: (card?.scrollWidth||0) > el.clientWidth + 1 };
    });
    console.log(`  ${t.padEnd(28)} scrollH=${m.scrollH} clientH=${m.clientH} overflowY=${m.overflowY} vScroll=${m.scrollH>m.clientH+1} hOverflow=${m.hOverflow}`);
    await p.screenshot({ path: `${OUT}/${tag}-${t.replace(/[^\w]+/g,'_').slice(0,20)}.png` });
  }
  console.log('  ERRORS:', errs.length?errs:'none');
  console.log('  NETFAIL:', netfail.length?netfail.slice(0,6):'none');
  await ctx.close();
}

await run('spanish', {width:1440,height:900}, 'es-desktop',
  ['Yo también (也)','Todos nosotros (都)','El libro que escribió','Enterarse de verdad (懂)','Llegar de verdad al resultado','Comparar con 比']);
await run('spanish', {width:1440,height:700}, 'es-short',
  ['Todos nosotros (都)','Qué le haces a la cosa','El libro que escribió']);
await run('spanish', {width:390,height:844}, 'es-mobile',
  ['Yo también (也)','El libro que escribió']);
await run('en', {width:1440,height:700}, 'en-short',
  ['Me too (也)','All of us (都)','The book he wrote','Getting it (懂)']);
await b.close();
