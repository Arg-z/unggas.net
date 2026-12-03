const fs = require('fs');
const path = require('path');
(async () => {
  const secrets = JSON.parse(fs.readFileSync(0, 'utf8'));
  const candidates = [],
    requests = [];
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  async function post(url, headers, body) {
    const r = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000)
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, data };
  }
  function collect(provider, scope, items) {
    for (const item of items || []) {
      if (!item.url) continue;
      candidates.push({
        provider,
        scope,
        url: item.url,
        title: item.title || '',
        excerpt: String(item.description || item.content || item.snippet || '').slice(0, 1000),
        search_date: item.published_date || item.published_at || item.date || null
      });
    }
  }
  async function firecrawl() {
    for (const scope of ['indonesia', 'internasional']) {
      for (let i = 0; i < secrets.firecrawl.length; i++) {
        try {
          const query =
            scope === 'indonesia' ? '(ayam OR telur OR unggas) peternak Indonesia' : 'poultry industry chicken egg markets bird flu';
          const { status, data } = await post(
            'https://api.firecrawl.dev/v2/search',
            { Authorization: 'Bearer ' + secrets.firecrawl[i] },
            { query, sources: ['news'], limit: 10, tbs: 'qdr:w' }
          );
          const items = Array.isArray(data.data) ? data.data : data.data?.news || [];
          requests.push({
            provider: 'Firecrawl',
            scope,
            key_slot: i + 1,
            status,
            count: items.length,
            id: data.id,
            credits: data.creditsUsed
          });
          if (status === 200 && data.success !== false) {
            collect('Firecrawl', scope, items);
            break;
          }
          if (![401, 402].includes(status)) break;
        } catch (e) {
          requests.push({ provider: 'Firecrawl', scope, key_slot: i + 1, error: e.name });
          break;
        }
      }
    }
  }
  async function tavily() {
    for (const scope of ['indonesia', 'internasional'])
      try {
        const { status, data } = await post(
          'https://api.tavily.com/search',
          { Authorization: 'Bearer ' + secrets.tavily },
          {
            query:
              scope === 'indonesia'
                ? 'Berita terbaru harga ayam telur peternak unggas Indonesia'
                : 'Latest poultry industry chicken egg markets avian influenza news',
            topic: 'news',
            time_range: 'week',
            search_depth: 'basic',
            max_results: 10,
            include_answer: false,
            include_raw_content: false,
            include_images: false,
            include_usage: true,
            ...(scope === 'indonesia'
              ? {
                  include_domains: [
                    'antaranews.com',
                    'detik.com',
                    'cnnindonesia.com',
                    'kompas.com',
                    'bisnis.com',
                    'kontan.co.id',
                    'pertanian.go.id',
                    'badanpangan.go.id'
                  ]
                }
              : {})
          }
        );
        requests.push({ provider: 'Tavily', scope, status, count: data.results?.length || 0, credits: data.usage?.credits });
        if (status === 200) collect('Tavily', scope, data.results);
        else if ([401, 402, 403, 429, 432, 433].includes(status)) break;
      } catch (e) {
        requests.push({ provider: 'Tavily', scope, error: e.name });
        break;
      }
  }
  async function keenable() {
    for (const scope of ['indonesia', 'internasional'])
      try {
        const { status, data } = await post(
          'https://api.keenable.ai/v1/search',
          { 'X-API-Key': secrets.keenable },
          {
            query:
              scope === 'indonesia'
                ? 'Berita terbaru peternakan unggas Indonesia harga ayam dan telur'
                : 'Latest international poultry industry and avian influenza news',
            max_results: 10,
            snippet_max_length: 350,
            published_after: since,
            published_before: new Date().toISOString()
          }
        );
        requests.push({ provider: 'Keenable', scope, status, count: data.results?.length || 0 });
        if (status === 200) collect('Keenable', scope, data.results);
        else if ([401, 402, 403, 429].includes(status)) break;
      } catch (e) {
        requests.push({ provider: 'Keenable', scope, error: e.name });
        break;
      }
  }
  await Promise.allSettled([firecrawl(), tavily(), keenable()]);
  const dir = path.join(__dirname, '..', 'work', 'news-search');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'discovery.json'),
    JSON.stringify({ created_at: new Date().toISOString(), requests, candidates }, null, 2),
    { mode: 0o600 }
  );
  console.log(
    JSON.stringify({
      requests,
      candidateCount: candidates.length,
      preview: candidates.map((c) => ({ provider: c.provider, scope: c.scope, title: c.title, url: c.url, date: c.search_date }))
    })
  );
})().catch((e) => {
  console.error(e.name);
  process.exit(1);
});
