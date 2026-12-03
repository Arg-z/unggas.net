const Parser = require('rss-parser');
(async () => {
  for (const u of [
    'https://www.majalahinfovet.com/feeds/posts/default?alt=rss',
    'https://www.poultryindonesia.com/feed/',
    'https://www.antaranews.com/rss/ekonomi.xml'
  ]) {
    try {
      const f = await new Parser().parseString(
        await require('../safe-fetch.cjs').fetchText(u, { maxBytes: 1024 * 1024, timeoutMs: 20000 })
      );
      console.log(
        JSON.stringify({
          url: u,
          title: f.title,
          total: f.items.length,
          items: f.items
            .slice(0, 6)
            .map((x) => ({ title: x.title, date: x.isoDate, link: x.link, summary: x.contentSnippet?.slice(0, 180) }))
        })
      );
    } catch (e) {
      console.log(u, e.message);
    }
  }
  for (const [n, u] of [
    ['pekanbaru', 'https://tpid.pekanbaru.go.id/tpid/komoditas/telur-ayam-ras-11?satuan=1'],
    ['kebumen', 'https://simbok.kebumenkab.go.id/web_v2/detail/cVNQNU1BYUZuUmFyVFFFbnlkVkpSUT09']
  ]) {
    try {
      const t = await require('../safe-fetch.cjs').fetchText(u, { timeoutMs: 20000 });
      require('fs').writeFileSync('probe-' + n + '.html', t);
      console.log(
        n,
        t
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .slice(0, 5500)
      );
    } catch (e) {
      console.log(n, e.message);
    }
  }
})();
