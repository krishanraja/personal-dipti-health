// One grounded answer from Claude, with live web search and fetch across the
// open web, minus forums, social media, sellers and known misinformation
// sites. Uses a direct Anthropic key when set, otherwise the Vercel AI
// Gateway authenticated by the deployment's OIDC token.
import Anthropic from '@anthropic-ai/sdk';

// Sources Ellie should prefer and that are labelled as such: Indian and UK
// health bodies, guideline societies, regulators, major hospitals and
// journals. Searching is not limited to these (D72).
export const TRUSTED_DOMAINS = [
  'nhs.uk', 'nice.org.uk', 'sdcep.org.uk', 'endocrinology.org', 'endocrine.org', 'ese-hormones.org', 'bnf.nice.org.uk',
  'medicines.org.uk', 'gov.uk', 'aae.org', 'ada.org', 'mouthhealthy.org', 'bda.org', 'ida.org.in', 'ies.org.in',
  'icmr.gov.in', 'mohfw.gov.in', 'cdsco.gov.in', 'aiims.edu', 'aasld.org', 'easl.eu', 'rheumatology.org', 'versusarthritis.org',
  'bsg.org.uk', 'britishlivertrust.org.uk', 'fda.gov', 'ema.europa.eu', 'nih.gov', 'medlineplus.gov', 'mayoclinic.org',
  'clevelandclinic.org', 'cochranelibrary.com', 'bmj.com', 'thelancet.com', 'nejm.org', 'jamanetwork.com',
  'academic.oup.com', 'springer.com', 'wiley.com', 'nature.com', 'sciencedirect.com',
  'who.int', 'cdc.gov', 'patient.info', 'healthdirect.gov.au', 'hopkinsmedicine.org', 'msdmanuals.com', 'uptodate.com',
  'gastro.org', 'gi.org', 'thyroid.org', 'btf-thyroid.org', 'diabetes.org.uk', 'rcgp.org.uk', 'rcpath.org', 'aafp.org',
  'apollohospitals.com', 'manipalhospitals.com', 'fortishealthcare.com', 'medanta.org', 'nimh.nih.gov',
];

// Never searched or read: forums and social media (rabbit holes), sellers,
// and sites known for health misinformation. Everything else is open.
export const BLOCKED_DOMAINS = [
  'reddit.com', 'quora.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net',
  'pinterest.com', 'youtube.com', 'healthunlocked.com', 'patientslikeme.com', 'inspire.com', 'healthboards.com',
  'amazon.com', 'amazon.in', 'flipkart.com', 'ebay.com', 'aliexpress.com',
  'mercola.com', 'naturalnews.com', 'greenmedinfo.com', 'draxe.com', 'goop.com', 'childrenshealthdefense.org',
  'wikihow.com', 'answers.com', 'ehow.com',
];

export function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

// A guideline body, health service, regulator, university, major hospital or journal.
export function isTrusted(url) {
  const h = hostOf(url);
  if (!h) return false;
  if (/\.(gov|gov\.in|gov\.uk|nic\.in|nhs\.uk|nhs\.scot|edu|ac\.uk|ac\.in|int)$/.test(h)) return true;
  return TRUSTED_DOMAINS.some(d => h === d || h.endsWith('.' + d));
}

const DIRECT_MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
const GATEWAY_MODEL = process.env.AI_GATEWAY_MODEL || 'anthropic/claude-opus-5.5';

function gatewayToken(req) {
  return process.env.AI_GATEWAY_API_KEY || req?.headers?.['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN;
}

export function aiProvider(req) {
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return gatewayToken(req) ? 'gateway' : null;
}

function client(req) {
  if (process.env.ANTHROPIC_API_KEY) return { c: new Anthropic({ timeout: 240000, maxRetries: 1 }), model: DIRECT_MODEL };
  return { c: new Anthropic({ apiKey: gatewayToken(req), baseURL: 'https://ai-gateway.vercel.sh', timeout: 240000, maxRetries: 1 }), model: GATEWAY_MODEL };
}

// Tool sets from fastest to plainest. If the route rejects one, try the next.
// searches and reads cap how many searches and full-page reads one reply may
// use. Plain search on purpose: the dynamic-filtering versions run code over
// every result set, which adds steps (and waiting) to each search (D76).
const NEAR = { type: 'approximate', city: 'Pune', region: 'Maharashtra', country: 'IN', timezone: 'Asia/Kolkata' };
export function toolsets({ searches = 3, reads = 1 } = {}) {
  const search = (extra = {}) => ({ type: 'web_search_20250305', name: 'web_search', max_uses: searches, blocked_domains: BLOCKED_DOMAINS, ...extra });
  const fetch = () => ({ type: 'web_fetch_20250910', name: 'web_fetch', max_uses: reads, blocked_domains: BLOCKED_DOMAINS, max_content_tokens: 12000 });
  return [
    { name: 'search+fetch', tools: [search({ user_location: NEAR }), fetch()] },
    { name: 'search', tools: [search({ user_location: NEAR })] },
    { name: 'search-plain', tools: [search()] },
    { name: 'none', tools: [] },
  ];
}

// Collect every URL the model actually saw from search or fetch.
function seenSources(content, into) {
  for (const b of content) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) if (r.url) into.set(r.url, r.title || r.url);
    }
    if (b.type === 'web_fetch_tool_result' && b.content && b.content.url) {
      into.set(b.content.url, b.content.content?.title || b.content.url);
    }
  }
}

// user: a string, or content blocks (text plus an image). onText(delta) gets
// the answer text as it is written. onText(null) means the text so far was a
// draft: a search or page read came after it, so a fresh answer follows.
export async function complete({ system, user, req, onProgress = () => {}, onText = () => {}, web = true, effort = 'medium', maxTokens = 16000, searches = 3, reads = 1 }) {
  // Local runs and UI tests only: the dev server installs a scripted model.
  if (globalThis.__mockComplete) return globalThis.__mockComplete({ system, user, onProgress, onText, web });
  if (!aiProvider(req)) { const e = new Error('no AI provider configured'); e.code = 'NO_AI'; throw e; }
  const { c, model } = client(req);
  let lastErr;
  const sets = toolsets({ searches, reads });
  for (const set of web ? sets : sets.slice(-1)) {
    try {
      const messages = [{ role: 'user', content: user }];
      const sources = new Map();
      let res, searches = 0, wrote = false;
      // Server tools can pause a long turn; resume it, at most three times.
      for (let i = 0; i < 4; i++) {
        // Stream so progress (searches, pages read) can be shown as it happens.
        const stream = c.messages.stream({
          model, max_tokens: maxTokens,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          output_config: { effort },
          ...(set.tools.length ? { tools: set.tools } : {}),
          messages,
        });
        stream.on('streamEvent', ev => {
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { wrote = true; onText(ev.delta.text); return; }
          if (ev.type !== 'content_block_start') return;
          const b = ev.content_block;
          if (b.type === 'server_tool_use') {
            // Text written before another search was a draft; the answer comes after.
            if (wrote) { wrote = false; onText(null); }
            onProgress({ kind: b.name === 'web_fetch' ? 'fetch' : b.name === 'web_search' ? 'search' : 'sift' });
          }
          else if (b.type === 'web_search_tool_result') onProgress({ kind: 'results', n: Array.isArray(b.content) ? b.content.length : 0 });
          else if (b.type === 'web_fetch_tool_result') onProgress({ kind: 'read' });
        });
        res = await stream.finalMessage();
        seenSources(res.content, sources);
        searches += res.content.filter(b => b.type === 'server_tool_use' && b.name === 'web_search').length;
        if (res.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: res.content });
      }
      if (res.stop_reason === 'refusal') { const e = new Error('model declined'); e.code = 'REFUSAL'; throw e; }
      // The answer is the text after the last tool result.
      let lastTool = -1;
      res.content.forEach((b, i) => { if (/_tool_result$|server_tool_use/.test(b.type)) lastTool = i; });
      const text = res.content.slice(lastTool + 1).filter(b => b.type === 'text').map(b => b.text).join('');
      console.log(JSON.stringify({ ai: aiProvider(req), tools: set.name, stop: res.stop_reason, searches, sources: sources.size, textLen: text.length, usage: res.usage }));
      return { text, model, tools: set.name, sources: [...sources].map(([url, title]) => ({ url, title })) };
    } catch (e) {
      lastErr = e;
      // Only a rejected request shape is worth retrying with a plainer tool set.
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      console.error(JSON.stringify({ aiToolsetRejected: set.name, message: String(e.message).slice(0, 200) }));
    }
  }
  throw lastErr;
}
