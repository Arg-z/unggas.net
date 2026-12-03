module.exports = function (rows, esc, date, money) {
  const groups = new Map();
  for (const row of rows) {
    const key = [row.region, row.price_type, row.unit, row.source_name].join(' / ');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return (
    [...groups]
      .map(([name, list]) => {
        const values = [...list].sort((a, b) => new Date(a.observed_at) - new Date(b.observed_at));
        if (values.length < 2) return `<p class="note">${esc(name)}: diperlukan dua pengamatan untuk grafik.</p>`;
        const low = Math.min(...values.map((r) => +r.price)),
          high = Math.max(...values.map((r) => +r.price));
        const first = +new Date(values[0].observed_at),
          last = +new Date(values.at(-1).observed_at);
        const points = values.map((r) => [
          50 + ((+new Date(r.observed_at) - first) / (last - first || 1)) * 710,
          175 - ((+r.price - low) / (high - low || 1)) * 130
        ]);
        const path = points
          .map(
            ([x, y], i) => `${i && +new Date(values[i].observed_at) - new Date(values[i - 1].observed_at) <= 86400000 ? 'L' : 'M'}${x},${y}`
          )
          .join(' ');
        return `<figure><figcaption>${esc(name)} · Rp ${money(values[0].price)} → Rp ${money(values.at(-1).price)}</figcaption><svg viewBox="0 0 820 235" role="img" aria-label="Histori harga ${esc(name)}"><path d="M50 190H780" stroke="#d9d9d9"/><path d="${path}" fill="none" stroke="#111" stroke-width="2"/>${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#111"/>`).join('')}<text x="50" y="220">${date(values[0].observed_at)}</text><text x="600" y="220">${date(values.at(-1).observed_at)}</text><text x="50" y="24">Tertinggi Rp ${money(high)} · Terendah Rp ${money(low)}</text></svg><p class="note">Titik menunjukkan pengamatan sumber. Garis diputus ketika tanggal pengamatan tidak berurutan.</p></figure>`;
      })
      .join('') || '<div class="empty"><h3>Histori belum tersedia</h3><p>Belum ada pengamatan terverifikasi untuk pilihan ini.</p></div>'
  );
};
