const assert = require('node:assert/strict');
const { test } = require('node:test');
const { todayWib, calendarDate, externalUrl, validId, priceInput } = require('../validation.cjs');
const valid = { commodity: 'telur', unit: 'kg', price: '25000.10', region: 'Audit market', price_type: 'konsumen', source_name: 'Audit', source_url: 'https://example.com/price', observed_at: '2026-12-06' };
test('calendar date validates leap years and WIB rollover', () => {
  assert.equal(todayWib(new Date('2026-12-05T17:00:00Z')), '2026-12-06');
  assert.equal(calendarDate('2024-02-29'), true);
  for (const x of ['2026-02-29','2026-11-31','2026-13-01','0000-01-01',null]) assert.equal(calendarDate(x), false);
});
test('price validation rejects malformed fields, inconsistent units and noncanonical dates', () => {
  assert.ok(priceInput(valid, '2026-12-06'));
  for (const patch of [{unit:'ekor'},{price:'0.001'},{price:'Infinity'},{region:['x','y']},{source_name:' '},{source_url:'https://'},{source_url:'javascript:alert(1)'},{source_url:'https://user:pass@example.com'},{observed_at:'2026-11-31'},{observed_at:'2026-12-07'}]) {
    assert.equal(priceInput({...valid,...patch}, '2026-12-06'), null);
  }
  assert.equal(externalUrl('https://example.com'), 'https://example.com/');
});
test('IDs stay in positive PostgreSQL integer range', () => {
  assert.equal(validId('2147483647'), true);
  for (const x of ['0','-1','2147483648','99999999999999', ['1']]) assert.equal(validId(x),false);
});
