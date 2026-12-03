const poultry =
  /\b(?:unggas|perunggasan|poultry|ayam|broilers?|petelur|telur|chickens?|eggs?|turkeys?|ducks?|bebek|itik|kalkun|puyuh|hatchery|hatcheries|pullets?)\b/i;
const specificPoultry = /\b(?:unggas|perunggasan|poultry|broilers?|petelur|hatchery|hatcheries|pullets?)\b/i;
const disease = /flu\s+burung|bird\s+flu|avian\s+(?:influenza|flu)|newcastle\s+disease|penyakit\s+newcastle|\bHPAI\b/i;
const production =
  /peternak|peternakan|kandang|pakan|pembibit|penetasan|budidaya|budi daya|perunggasan|poultry|broiler|petelur|hatchery|hatcheries|pullet|\b(?:farms?|farmers?|farming|feed|flocks?|breeders?|hatching|hatched|biosecurity|layers?|free[ -]range|pasture[ -]raised|beak)\b/i;
const trade =
  /harga|pasar|pasokan|ekspor|impor|distribusi|penyerapan|\b(?:prices?|markets?|supply|exports?|imports?|sales|wholesale|retail|trade|costs?|costlier|cheaper|cheapest)\b/i;
const husbandry =
  /nutrisi|produksi|produktivitas|populasi|vaksin|wabah|penyakit|biosekuriti|kesejahteraan|pemeliharaan|bobot|genetik|konsumsi|gizi|\b(?:nutrition|production|productivity|output|inventory|vaccine|outbreak|disease|welfare|weight|genetic|producers?|industry|industries|processing|processed|consumption)\b/i;
const otherAnimals = /\b(?:sapi|kerbau|holstein|kambing|domba|babi|ikan|beef|cattle|dairy|pigs?|pork|swine|sheep|goats?|fish|lamb)\b/i;
const foodOrEntertainment =
  /\b(?:resep|masak|memasak|kuliner|restoran|menu|lezat|enak|recipes?|cooking|restaurant|delicious|selebriti|artis|sinetron|zodiak)\b/i;
const incidental =
  /\b(?:(?:mi|mie|bakmi|soto|bubur|sate|nasi|bakso)\s+ayam|(?:adu|aduan|sabung)\s+ayam|ayam\s+(?:kampus|kampusnya)|telur\s+(?:paskah|dadar|ceplok|asin)|(?:easter|chocolate)\s+eggs?|(?:fried|roast|roasted)\s+chicken|chicken\s+(?:nuggets?|soup|run|jockey))\b/gi;
const text = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\b(?:POULTRYINDONESIA|Poultry Indonesia|The Poultry Site|Zootecnica International|Majalah Infovet)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
function relevant(title, summary = '') {
  title = text(title);
  summary = text(summary).slice(0, 450);
  if (foodOrEntertainment.test(title) && !production.test(title)) return false;
  title = title.replace(incidental, ' ');
  summary = summary.replace(incidental, ' ');
  if (disease.test(title)) return true;
  if (specificPoultry.test(title)) return true;
  if (poultry.test(title) && (production.test(title) || trade.test(title) || husbandry.test(title))) return true;
  if (/\b(?:DOC|layers?)\b/i.test(title) && poultry.test(summary) && production.test(summary)) return true;
  if (otherAnimals.test(title)) return false;
  return summary.split(/[.!?]+/).some((sentence) => {
    if (disease.test(sentence)) return true;
    if (!poultry.test(sentence)) return false;
    // Mixed livestock lists need a poultry-specific relationship or a trade topic.
    if (otherAnimals.test(sentence))
      return (
        trade.test(sentence) ||
        /(?:pakan|nutrisi|peternak|peternakan)\s+(?:ayam|unggas)|poultry\s+(?:feed|farms?|producers?|leads|output|production)/i.test(
          sentence
        )
      );
    return specificPoultry.test(sentence) || production.test(sentence) || trade.test(sentence) || husbandry.test(sentence);
  });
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
