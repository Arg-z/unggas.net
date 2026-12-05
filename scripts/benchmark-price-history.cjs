// Reproducible before/after index benchmark. Uses temporary tables only.
const { Pool } = require('pg');
const assert = require('node:assert/strict');

async function main() {
  const url = new URL(process.env.UNGGAS_TEST_DATABASE_URL);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(
    ['localhost', '127.0.0.1'].includes(url.hostname) && /^\/unggas_test(?:_[a-z0-9_]+)?$/.test(url.pathname),
    'Refusing non-test database'
  );
  const pool = new Pool({ connectionString: url.toString(), max: 1, statement_timeout: 60000 });
  const client = await pool.connect();
  try {
    await client.query(
      'CREATE TEMP TABLE bench_prices(id integer GENERATED ALWAYS AS IDENTITY,commodity text,price numeric(14,2),unit text,region text,price_type text,source_name text,source_url text,observed_at date,collected_at timestamptz DEFAULT now())'
    );
    await client.query(
      "INSERT INTO bench_prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at) SELECT 'telur',25000,'kg','Fixture city '||(g%10)||' · Market '||(g%100),'konsumen','Synthetic','https://example.com',(now() AT TIME ZONE 'Asia/Jakarta')::date-(g/100)::int FROM generate_series(0,99999) g"
    );
    await client.query('CREATE INDEX bench_history ON bench_prices(commodity,observed_at DESC)');
    await client.query('CREATE UNIQUE INDEX bench_observation ON bench_prices(commodity,region,price_type,source_name,observed_at)');
    await client.query('ANALYZE bench_prices');
    const sql =
      "EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM bench_prices WHERE ($1='' OR commodity=$1) AND ($2='' OR split_part(region,' · ',1)=$2) AND ($3='' OR region=$3) AND observed_at > (now() AT TIME ZONE 'Asia/Jakarta')::date - $4::int ORDER BY observed_at DESC,id DESC LIMIT 500";
    async function benchmark(params) {
      const times = [];
      let plan;
      for (let i = 0; i < 13; i++) {
        const result = (await client.query(sql, params)).rows[0]['QUERY PLAN'][0];
        if (i >= 2) times.push(result['Execution Time']);
        plan = result.Plan;
      }
      times.sort((a, b) => a - b);
      return {
        medianMs: times[5],
        minMs: times[0],
        maxMs: times.at(-1),
        actualRows: plan['Actual Rows'],
        plan: plan.Plans?.[0]?.['Node Type']
      };
    }
    const before = await benchmark(['', '', '', 30]);
    await client.query('CREATE INDEX bench_date_id ON bench_prices(observed_at DESC,id DESC)');
    const after = await benchmark(['', '', '', 30]);
    console.log(
      JSON.stringify(
        {
          rows: 100000,
          warmups: 2,
          samples: 11,
          before,
          after,
          improvementPercent: +((1 - after.medianMs / before.medianMs) * 100).toFixed(2),
          speedup: +(before.medianMs / after.medianMs).toFixed(2)
        },
        null,
        2
      )
    );
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
