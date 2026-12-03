require('dotenv').config({ quiet: true });
const { Pool } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
const { relevant } = require('../relevance.cjs');

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run')))
    throw Error('Use --dry-run (default) or --apply');
  const apply = args.includes('--apply');
  const db = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  let client;
  try {
    client = await db.connect();
    await client.query('BEGIN');
    const { rows } = await client.query(
      "SELECT id,title,summary,article_url,source_name,visible FROM articles WHERE visible=true AND content_kind='ringkasan' ORDER BY id" +
        (apply ? ' FOR UPDATE' : '')
    );
    const rejected = rows.filter((a) => !relevant(a.title, a.summary));
    let auditFile;
    if (apply && rejected.length) {
      const directory = path.join(__dirname, '../work/curation');
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      auditFile = path.join(directory, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.writeFileSync(auditFile, JSON.stringify({ reviewed_at: new Date().toISOString(), before: rejected }, null, 2), {
        mode: 0o600,
        flag: 'wx'
      });
      const ids = rejected.map((a) => a.id);
      const result = await client.query('UPDATE articles SET visible=false WHERE id=ANY($1::int[]) AND visible=true', [ids]);
      if (result.rowCount !== ids.length) throw Error('Article count changed during curation');
      await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [
        'Kurasi relevansi berita',
        'berhasil',
        result.rowCount
      ]);
    }
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(
      JSON.stringify(
        { mode: apply ? 'apply' : 'dry-run', reviewed: rows.length, rejected, hidden: apply ? rejected.length : 0, auditFile },
        null,
        2
      )
    );
  } catch (e) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    if (client) client.release();
    await db.end();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
