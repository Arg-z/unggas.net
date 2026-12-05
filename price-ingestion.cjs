const { transaction } = require('./database.cjs');
const { priceInput, todayWib } = require('./validation.cjs');
const priceCache = require('./price-cache.cjs');
async function storePrices(db, rows, sourceName) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 10000) throw Error('Jumlah observasi sumber tidak valid');
  const unique = new Map();
  for (const row of rows) {
    if (typeof row.price !== 'number' || !Number.isFinite(row.price)) throw Error('Harga sumber tidak valid');
    const values = priceInput({ ...row, price: row.price.toFixed(2) }, todayWib());
    if (!values || values[5] !== sourceName) throw Error('Observasi sumber tidak valid');
    const key = JSON.stringify([values[0], values[3], values[4], values[5], values[7]]);
    if (unique.has(key) && JSON.stringify(unique.get(key)) !== JSON.stringify(values)) throw Error('Observasi sumber bertentangan');
    unique.set(key, values);
  }
  const items = [...unique.values()];
  const count = await transaction(db, async (client) => {
    let count = 0;
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200);
      const placeholders = chunk.map((_, j) => '(' + Array.from({ length: 8 }, (_, k) => '$' + (j * 8 + k + 1)).join(',') + ')').join(',');
      const result = await client.query(
        'INSERT INTO prices(commodity,price,unit,region,price_type,source_name,source_url,observed_at) VALUES ' +
          placeholders +
          ' ON CONFLICT(commodity,region,price_type,source_name,observed_at) DO UPDATE SET price=excluded.price,unit=excluded.unit,source_url=excluded.source_url,collected_at=now()' +
          ' WHERE (prices.price,prices.unit,prices.source_url) IS DISTINCT FROM (excluded.price,excluded.unit,excluded.source_url)',
        chunk.flat()
      );
      count += result.rowCount;
    }
    await client.query('UPDATE sources SET last_success=now() WHERE name=$1', [sourceName]);
    await client.query('INSERT INTO sync_logs(source_name,status,count) VALUES($1,$2,$3)', [sourceName, 'berhasil', count]);
    return count;
  });
  priceCache.invalidate();
  return count;
}
module.exports = { storePrices };
