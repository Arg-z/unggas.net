const fs = require('fs');
(async () => {
  const key = fs.readFileSync(0, 'utf8').trim();
  const file = __dirname + '/../work/news-search/discovery.json';
  const job = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [scope, query] of [
    ['indonesia', 'JAPFA LPER ayam broiler jagung peternak Indonesia'],
    ['internasional', 'poultry news chicken eggs bird flu']
  ]) {
    try {
      const r = await fetch('https://api.firecrawl.dev/v2/search', {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, sources: ['web'], limit: 10, tbs: 'qdr:w' }),
        signal: AbortSignal.timeout(45000)
      });
      const data = await r.json();
      const items = Array.isArray(data.data) ? data.data : data.data?.web || [];
      job.requests.push({ provider: 'Firecrawl', scope, status: r.status, count: items.length, id: data.id, credits: data.creditsUsed });
      if (r.ok) {
        for (const item of items)
          job.candidates.push({
            provider: 'Firecrawl',
            scope,
            url: item.url,
            title: item.title || '',
            excerpt: String(item.description || '').slice(0, 1000),
            search_date: item.published_at || item.date || null
          });
      } else break;
    } catch (e) {
      job.requests.push({ provider: 'Firecrawl', scope, error: e.name });
      break;
    }
  }
  fs.writeFileSync(file, JSON.stringify(job, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ requests: job.requests.slice(-2), newCandidates: job.candidates.slice(38) }));
  process.exit(0);
})().catch((e) => {
  console.error(e.name);
  process.exit(1);
});
