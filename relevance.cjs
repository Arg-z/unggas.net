const poultry =
  /unggas|perunggasan|poultry|\bayam\b|broiler|petelur|\btelur\b|flu burung|biosekuriti|\bDOC\b|newcastle\s+disease|penyakit\s+newcastle|\blayer\b|\bchickens?\b|\beggs?\b|\bturkeys?\b|\bducks?\b|bird flu|avian influenza|hatchery|hatcheries/i;
function relevant(title, summary = '') {
  if (poultry.test(title)) return true;
  if (
    /\bsapi\b|holstein|\bkambing\b|\bdomba\b|\bbabi\b|\bikan\b|\bbeef\b|\bcattle\b|\bdairy\b|\bpigs?\b|\bpork\b|\bswine\b|\bsheep\b|\bgoats?\b/i.test(
      title
    )
  )
    return false;
  return poultry.test(summary.slice(0, 450));
}
function teaser(value) {
  const text = String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 300) return text;
  return text.slice(0, 300).replace(/\s+\S*$/, '') + '…';
}
module.exports = { relevant, teaser };
