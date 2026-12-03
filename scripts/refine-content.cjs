require('dotenv').config({ quiet: true });
const { Pool } = require('pg'),
  { relevant, teaser } = require('../relevance.cjs'),
  Parser = require('rss-parser');
(async () => {
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  let hidden = 0,
    updated = 0;
  for (const url of ['https://www.majalahinfovet.com/feeds/posts/default?alt=rss', 'https://www.poultryindonesia.com/feed/']) {
    const feed = await new Parser().parseString(
      await require('../safe-fetch.cjs').fetchText(url, { maxBytes: 1024 * 1024, timeoutMs: 20000 })
    );
    for (const a of feed.items) {
      if (!a.link) continue;
      const isRelevant = relevant(a.title, a.contentSnippet || a.summary || '');
      const r = await db.query('UPDATE articles SET summary=$1,visible=CASE WHEN $2 THEN visible ELSE false END WHERE article_url=$3', [
        teaser(a.contentSnippet || a.summary),
        isRelevant,
        a.link
      ]);
      updated += r.rowCount;
      if (!isRelevant) hidden += r.rowCount;
    }
  }
  console.log(JSON.stringify({ updated, irrelevantHidden: hidden }));
  await db.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
