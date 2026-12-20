const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderHome } = require('../home-page.cjs');
const esc = (value) => String(value ?? '').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fixture = { regions: '', prices: 'PRICE_FIXTURE', guides: 'GUIDE_FIXTURE', articleRows: (rows) => rows.map((row) => esc(row.title)).join(' '), esc, date: () => '7 Des 2026' };
test('homepage prioritizes news and keeps price and guide sections', () => {
  const rows = Array.from({length: 8}, (_, i) => ({id: i+1, slug: 'story', title: 'Story '+i, category: 'pasar'}));
  const html = renderHome({...fixture, rows});
  assert.match(html, /<h1[^>]*><a href="\/berita\/artikel\/1\/story">Story 0/);
  for (const row of rows) assert.equal(html.split(row.title).length, 2);
  assert.ok(html.indexOf('Story 0') < html.indexOf('PRICE_FIXTURE'));
  assert.match(html, /GUIDE_FIXTURE/);
});
test('homepage marks the lead summary language', () => {
  const html = renderHome({...fixture, rows: [{id: 1, slug: 'story', title: 'Story', summary: 'English summary', language: 'en'}]});
  assert.match(html, /<p class="lead" lang="en">English summary<\/p>/);
});
test('homepage empty state and untrusted headline are safe', () => {
  assert.match(renderHome({...fixture, rows: []}), /Informasi perunggasan Indonesia/);
  const html = renderHome({...fixture, rows: [{id: 1, slug: 'test', title: '<script>', summary: '<img>'}]});
  assert.doesNotMatch(html, /<script>|<img>/);
  assert.match(html, /&lt;script>/);
});
