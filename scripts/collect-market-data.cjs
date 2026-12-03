require('dotenv').config({ quiet: true });
const { Pool } = require('pg');
const { definitions, schema } = require('../market-data.cjs');
(async () => {
  const key = require('fs').readFileSync(0, 'utf8').trim();
  if (!/^[a-z0-9]{32}$/.test(key)) throw Error('Format key FRED tidak sesuai');
  async function get(path, params) {
    const url = new URL('https://api.stlouisfed.org/fred/' + path);
    url.search = new URLSearchParams({ ...params, api_key: key, file_type: 'json' });
    const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw Error(path + ': HTTP ' + r.status);
    return r.json();
  }
  const fetched = [];
  for (const c of definitions) {
    const [meta, data] = await Promise.all([
      get('series', { series_id: c.id }),
      get('series/observations', { series_id: c.id, sort_order: 'desc', limit: '36' })
    ]);
    const metadata = meta.seriess?.[0];
    if (!metadata || metadata.id !== c.id || metadata.frequency !== 'Monthly' || metadata.units !== c.expectedUnit)
      throw Error('Metadata tidak sesuai: ' + c.id);
    const observations = data.observations.filter((o) => o.value !== '.');
    if (
      !observations.length ||
      observations.some(
        (o) =>
          !/^\d{4}-\d{2}-01$/.test(o.date) || !Number.isFinite(Number(o.value)) || Number(o.value) <= 0 || new Date(o.date) > new Date()
      )
    )
      throw Error('Observasi tidak valid: ' + c.id);
    fetched.push({ ...c, metadata, observations });
  }
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await schema(db);
    const client = await db.connect();
    const fetchedAt = new Date().toISOString();
    try {
      await client.query('BEGIN');
      for (const c of fetched) {
        await client.query(
          `INSERT INTO market_series(id,name,provider,region,unit,source_url,metadata,fetched_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET metadata=excluded.metadata,fetched_at=excluded.fetched_at`,
          [c.id, c.name, c.provider, c.region, c.unit, 'https://fred.stlouisfed.org/series/' + c.id, JSON.stringify(c.metadata), fetchedAt]
        );
        for (const o of c.observations)
          await client.query(
            `INSERT INTO market_observations(series_id,period,value,original_value) VALUES($1,$2,$3,$4) ON CONFLICT(series_id,period) DO UPDATE SET value=excluded.value,original_value=excluded.original_value,collected_at=now() WHERE market_observations.value<>excluded.value`,
            [c.id, o.date, o.value, o.value]
          );
        await client.query(
          `INSERT INTO sources(name,type,url,last_success) VALUES($1,'data pasar internasional',$2,$3) ON CONFLICT(name) DO UPDATE SET last_success=excluded.last_success`,
          ['FRED · ' + c.id, 'https://fred.stlouisfed.org/series/' + c.id, fetchedAt]
        );
      }
      await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [
        'FRED · histori internasional',
        'berhasil',
        fetched.reduce((n, c) => n + c.observations.length, 0)
      ]);
      await client.query('COMMIT');
      console.log(
        JSON.stringify({
          imported: fetched.map((c) => ({ id: c.id, name: c.name, observations: c.observations.length, latest: c.observations[0].date }))
        })
      );
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } finally {
    await db.end();
  }
})().catch((e) => {
  console.error(String(e.message).replace(/api_key=[^&\s]+/g, 'api_key=[REDACTED]'));
  process.exit(1);
});
