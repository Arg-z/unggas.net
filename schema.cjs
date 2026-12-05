// Seluruh DDL unggas-portal dipusatkan di sini agar perubahan skema terlihat di satu tempat.
// Semua pernyataan idempoten (IF NOT EXISTS), jadi aman dijalankan setiap startup.
async function ensureArticles(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS articles(id serial PRIMARY KEY,title text NOT NULL,slug text NOT NULL,normalized_title text UNIQUE NOT NULL,summary text,source_name text NOT NULL,article_url text UNIQUE NOT NULL,published_at timestamptz NOT NULL,category text NOT NULL,visible boolean NOT NULL DEFAULT true,search tsvector GENERATED ALWAYS AS (to_tsvector('simple',title||' '||coalesce(summary,'')||' '||category)) STORED);
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS source_scope text NOT NULL DEFAULT 'indonesia';
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'id';
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS content_kind text NOT NULL DEFAULT 'ringkasan';
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS content_blocks jsonb;
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS data_snapshot jsonb;
    CREATE INDEX IF NOT EXISTS article_search ON articles USING gin(search);
    CREATE INDEX IF NOT EXISTS article_date ON articles(published_at DESC);
    CREATE INDEX IF NOT EXISTS article_public_date ON articles(published_at DESC,id DESC) WHERE visible;
    CREATE INDEX IF NOT EXISTS article_public_category ON articles(category,published_at DESC,id DESC) WHERE visible;
    CREATE INDEX IF NOT EXISTS article_public_scope ON articles(source_scope,published_at DESC,id DESC) WHERE visible;`);
}

async function ensurePrices(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS prices(id serial PRIMARY KEY,commodity text NOT NULL,price numeric(14,2) NOT NULL CHECK(price>0),unit text NOT NULL,region text NOT NULL,price_type text NOT NULL,source_name text NOT NULL,source_url text NOT NULL,observed_at date NOT NULL,collected_at timestamptz DEFAULT now());
    CREATE INDEX IF NOT EXISTS price_history ON prices(commodity,observed_at DESC);
    CREATE INDEX IF NOT EXISTS prices_date_id_idx ON prices(observed_at DESC,id DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS prices_source_observation ON prices(commodity,region,price_type,source_name,observed_at);`);
}

async function ensureSources(db) {
  await db.query('CREATE TABLE IF NOT EXISTS sources(id serial PRIMARY KEY,name text UNIQUE,type text,url text,last_success timestamptz)');
}

async function ensureSyncLogs(db) {
  await db.query(
    'CREATE TABLE IF NOT EXISTS sync_logs(id serial PRIMARY KEY,source_name text,status text,count int,error text,created_at timestamptz DEFAULT now()); CREATE INDEX IF NOT EXISTS sync_logs_created_at ON sync_logs(created_at)'
  );
}

async function ensureMarket(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS market_series(id text PRIMARY KEY,name text NOT NULL,provider text NOT NULL,region text NOT NULL,unit text NOT NULL,source_url text NOT NULL,metadata jsonb NOT NULL,fetched_at timestamptz NOT NULL);
    CREATE TABLE IF NOT EXISTS market_observations(series_id text REFERENCES market_series(id),period date NOT NULL,value numeric NOT NULL CHECK(value>0),original_value text NOT NULL,collected_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(series_id,period));`);
}

async function ensureAll(db) {
  for (const ensure of [ensureArticles, ensurePrices, ensureSources, ensureSyncLogs, ensureMarket]) await ensure(db);
}

module.exports = { ensureArticles, ensurePrices, ensureSources, ensureSyncLogs, ensureMarket, ensureAll };
