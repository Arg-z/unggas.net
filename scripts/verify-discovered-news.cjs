const fs = require('fs');
const cheerio = require('cheerio');
const { relevant, teaser } = require('../relevance.cjs');
const allowed = [
  'antaranews.com',
  'detik.com',
  'bisnis.com',
  'koran-jakarta.com',
  'medcom.id',
  'rri.co.id',
  'beritasatu.com',
  'zootecnicainternational.com',
  'whtc.com',
  'bbc.com',
  'manilatimes.net',
  'cbc.ca',
  'vetandlife.ru',
  'beritakotamakassar.com',
  'sulselsatu.com',
  'suaramakassar.com'
];
function safe(s) {
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      allowed.some((d) => u.hostname === d || u.hostname.endsWith('.' + d))
    );
  } catch {
    return false;
  }
}
async function get(url) {
  for (let i = 0; i < 5; i++) {
    if (!safe(url)) throw Error('outside publisher allowlist');
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (r.status >= 300 && r.status < 400) {
      url = new URL(r.headers.get('location'), url).href;
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status);
    return { html: await r.text(), url };
  }
  throw Error('redirect limit');
}
function objects(o) {
  if (!o || typeof o !== 'object') return [];
  return [o, ...Object.values(o).flatMap((v) => (Array.isArray(v) ? v.flatMap(objects) : objects(v)))];
}
async function main() {
  const d = JSON.parse(fs.readFileSync('work/news-search/discovery.json'));
  const accepted = [],
    rejected = [];
  const seen = new Set();
  for (const c of d.candidates) {
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    if (!safe(c.url) || /\.pdf|info-pangan|infohargaternak/i.test(c.url)) continue;
    try {
      const { html, url } = await get(c.url);
      const $ = cheerio.load(html);
      const meta = (k) =>
        $('meta')
          .filter((_, e) => [$(e).attr('property'), $(e).attr('name'), $(e).attr('itemprop')].includes(k))
          .first()
          .attr('content');
      const ld = [];
      $('script[type="application/ld+json"]').each((_, e) => {
        try {
          ld.push(...objects(JSON.parse($(e).text())));
        } catch {}
      });
      const art = ld.find((o) => /NewsArticle|Article|ReportageNewsArticle/.test(JSON.stringify(o['@type'] || '')) && o.headline) || {};
      const title = String(art.headline || meta('og:title') || $('h1').first().text()).trim();
      const date = art.datePublished || meta('article:published_time') || meta('datePublished') || meta('pubdate');
      if (!date || !Number.isFinite(Date.parse(date))) throw Error('publication date missing');
      const time = Date.parse(date),
        now = Date.now();
      if (time > now + 300000 || time < now - 14 * 86400000) throw Error('outside last 14 days: ' + date);
      const summary = teaser(art.description || meta('og:description') || meta('description') || '');
      if (!relevant(title, summary)) throw Error('not poultry news');
      let canonical = $('link[rel="canonical"]').attr('href');
      canonical = canonical ? new URL(canonical, url).href : url;
      if (!safe(canonical) || new URL(canonical).hostname.replace(/^www\./, '') !== new URL(url).hostname.replace(/^www\./, ''))
        canonical = url;
      const u = new URL(canonical);
      u.hash = '';
      for (const k of [...u.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(k)) u.searchParams.delete(k);
      const source =
        typeof art.publisher?.name === 'string' ? art.publisher.name : meta('og:site_name') || u.hostname.replace(/^www\./, '');
      accepted.push({
        title,
        summary,
        article_url: u.href.replace(/\/$/, ''),
        published_at: new Date(time).toISOString(),
        source_name: source,
        source_scope: c.scope,
        language: c.scope === 'indonesia' ? 'id' : 'en',
        provider: c.provider,
        discovered_url: c.url
      });
    } catch (e) {
      rejected.push({ url: c.url, reason: e.message });
    }
  }
  fs.writeFileSync(
    'work/news-search/verified.json',
    JSON.stringify({ checked_at: new Date().toISOString(), accepted, rejected }, null, 2),
    { mode: 0o600 }
  );
  console.log(JSON.stringify({ accepted, rejected }, null, 2));
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
