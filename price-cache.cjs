// Only fixed, public price queries may be cached; never article visibility or admin responses.
function createCache({ ttl = 30000, maxEntries = 8, maxRows = 5000, clock = Date.now } = {}) {
  const entries = new Map();
  function get(key, load) {
    const existing = entries.get(key);
    if (existing && (existing.pending || existing.expires > clock())) return existing.promise;
    entries.delete(key);
    while (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
    const entry = { pending: true, expires: 0 };
    entry.promise = Promise.resolve()
      .then(load)
      .then(
        (value) => {
          entry.pending = false;
          entry.expires = clock() + ttl;
          if (Array.isArray(value.rows) && value.rows.length > maxRows && entries.get(key) === entry) entries.delete(key);
          return value;
        },
        (error) => {
          if (entries.get(key) === entry) entries.delete(key);
          throw error;
        }
      );
    entries.set(key, entry);
    return entry.promise;
  }
  return { get, clear: () => entries.clear() };
}
const priceCache = createCache();
const areas = (db) =>
  priceCache.get('areas', () =>
    db.query("SELECT DISTINCT region, commodity, split_part(region, ' · ', 1) AS city FROM prices ORDER BY city, region, commodity")
  );
const cards = (db) =>
  priceCache.get('cards', () =>
    db.query(
      'SELECT DISTINCT ON (commodity) commodity,price,region,unit,price_type,observed_at FROM prices ORDER BY commodity,observed_at DESC,id DESC'
    )
  );
module.exports = { createCache, areas, cards, invalidate: priceCache.clear };
