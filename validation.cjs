const commodities = require('./commodities.cjs');

const wibFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const todayWib = (now = new Date()) => wibFormatter.format(now);
function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}
function externalUrl(value) {
  if (typeof value !== 'string' || value.length > 2000 || /[\x00-\x20\x7f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (!/^https?:\/\//i.test(value) || !['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password)
      return null;
    return url.href.length <= 2000 ? url.href : null;
  } catch {
    return null;
  }
}
function validId(value) {
  return typeof value === 'string' && /^\d{1,10}$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647;
}
function priceInput(body, today = todayWib()) {
  const fields = ['commodity', 'price', 'unit', 'region', 'price_type', 'source_name', 'source_url', 'observed_at'];
  if (!body || fields.some((f) => typeof body[f] !== 'string')) return null;
  const { commodity, unit, price_type, observed_at } = body;
  const region = body.region.trim(),
    source_name = body.source_name.trim(),
    source_url = externalUrl(body.source_url);
  if (
    !commodities.some((c) => c[0] === commodity && c[2] === unit) ||
    !/^\d{1,10}(?:\.\d{1,2})?$/.test(body.price) ||
    Number(body.price) < 0.01 ||
    Number(body.price) > 1e9 ||
    !['produsen', 'konsumen', 'acuan'].includes(price_type) ||
    !region ||
    region.length > 100 ||
    !source_name ||
    source_name.length > 120 ||
    /[\x00-\x1f\x7f]/.test(region + source_name) ||
    !source_url ||
    !calendarDate(observed_at) ||
    observed_at > today
  )
    return null;
  return [commodity, body.price, unit, region, price_type, source_name, source_url, observed_at];
}
module.exports = { todayWib, calendarDate, externalUrl, validId, priceInput };
