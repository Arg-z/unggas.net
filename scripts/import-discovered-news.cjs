require('dotenv').config({ quiet: true });
const fs = require('fs'),
  cheerio = require('cheerio'),
  { Pool } = require('pg');
const { relevant } = require('../relevance.cjs');
const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const canonical = (s) => s.replace(/\/\/$/, '').replace(/\/$/, '').replace('://www.', '://');
async function main() {
  const report = JSON.parse(fs.readFileSync('work/news-search/verified.json'));
  const db = new Pool({ connectionString: process.env.DATABASE_URL, ...require('../database.cjs').poolOptions });
  const client = await db.connect();
  const result = { added: [], duplicates: 0, held: [] };
  try {
    await client.query('BEGIN');
    await client.query(
      `CREATE TABLE IF NOT EXISTS news_discoveries(id serial PRIMARY KEY,provider text NOT NULL,discovered_url text NOT NULL,article_id integer REFERENCES articles(id),discovered_at timestamptz NOT NULL DEFAULT now(),UNIQUE(provider,discovered_url))`
    );
    for (const a of report.accepted) {
      if (
        !require('../validation.cjs').externalUrl(a.article_url) ||
        !Number.isFinite(Date.parse(a.published_at)) ||
        new Date(a.published_at) > new Date() ||
        !['indonesia', 'internasional'].includes(a.source_scope) ||
        !['id', 'en'].includes(a.language)
      ) {
        result.held.push({ title: a.title, reason: 'invalid article metadata' });
        continue;
      }
      if (!relevant(a.title, a.summary)) {
        result.held.push({ title: a.title, reason: 'not poultry news' });
        continue;
      }
      if (/\/530123\//.test(a.article_url)) {
        result.held.push({ title: a.title, reason: 'publication date conflicts with Ramadan context' });
        continue;
      }
      const normalized = slug(a.title);
      const near = await client.query(
        `SELECT id,article_url,normalized_title FROM articles WHERE article_url=$1 OR normalized_title=$2 OR published_at BETWEEN $3::timestamptz-interval '72 hours' AND $3::timestamptz+interval '72 hours'`,
        [a.article_url, normalized, a.published_at]
      );
      const words = new Set(normalized.split('-'));
      const duplicate = near.rows.find((r) => {
        if (canonical(r.article_url) === canonical(a.article_url) || r.normalized_title === normalized) return true;
        const other = new Set(r.normalized_title.split('-'));
        const overlap = [...words].filter((w) => other.has(w)).length;
        return overlap / (words.size + other.size - overlap) > 0.88;
      });
      let id = duplicate?.id;
      if (id) result.duplicates++;
      else {
        const category = /harga|pasar|pasokan|market|price|export|import|supply|production/i.test(a.title)
          ? 'pasar'
          : /penyakit|vaksin|flu burung|disease|vaccine|bird flu|avian|biosecurity/i.test(a.title)
            ? 'kesehatan'
            : /kebijakan|menteri|aturan|pemerintah|policy|regulation|government/i.test(a.title)
              ? 'kebijakan'
              : 'industri';
        const summary = cheerio
          .load('<div>' + a.summary + '</div>')('div')
          .first()
          .text();
        const inserted = await client.query(
          `INSERT INTO articles(title,slug,normalized_title,summary,source_name,article_url,published_at,category,source_scope,language) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id`,
          [a.title, normalized, normalized, summary, a.source_name, a.article_url, a.published_at, category, a.source_scope, a.language]
        );
        id = inserted.rows[0]?.id;
        if (!id) {
          result.duplicates++;
          continue;
        }
        result.added.push({
          id,
          title: a.title,
          scope: a.source_scope,
          published_at: a.published_at,
          path: '/berita/artikel/' + id + '/' + normalized
        });
      }
      await client.query(`INSERT INTO news_discoveries(provider,discovered_url,article_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [
        a.provider,
        a.discovered_url,
        id
      ]);
      await client.query(
        `INSERT INTO sources(name,type,url,last_success) VALUES($1,'penerbit berita',$2,now()) ON CONFLICT(name) DO UPDATE SET last_success=now()`,
        [a.source_name, new URL(a.article_url).origin]
      );
    }
    await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [
      'Pencarian Firecrawl, Keenable, Tavily',
      'berhasil',
      result.added.length
    ]);
    await client.query('COMMIT');
    fs.writeFileSync('work/news-search/import-result.json', JSON.stringify(result, null, 2), { mode: 0o600 });
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
    await db.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
