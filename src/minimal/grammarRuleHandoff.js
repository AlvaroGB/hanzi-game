// One-shot handoff of the rule picked in Knowledge → Grammar ("Practise this
// pattern") to the Study runner that mounts a moment later. The launcher
// (MinimalApp.goStudy) only forwards { focusDrill: 'grammar' }, so the rule id
// rides here instead of through props. Read on Study mount, then cleared; a short TTL
// keeps a launch that never happened (overview open, chunk load failed) from
// pinning some later, unrelated grammar session. "Study again" re-arms it.

const TTL_MS = 30_000;
let pending = null; // { ruleId, at }

export function armGrammarRule(ruleId, now = Date.now()) {
  pending = ruleId ? { ruleId: String(ruleId), at: now } : null;
}

export function clearGrammarRule() {
  pending = null;
}

/** The armed rule id if fresh, without clearing (safe in a StrictMode
 *  double-run state initializer). Clear it from an effect once mounted. */
export function peekGrammarRule(now = Date.now()) {
  if (!pending || now - pending.at > TTL_MS) return null;
  return pending.ruleId;
}
