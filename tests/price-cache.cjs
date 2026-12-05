const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createCache} = require('../price-cache.cjs');
test('cache coalesces concurrent queries, expires and invalidates', async () => {
  let time=0,calls=0;const cache=createCache({ttl:10,clock:()=>time});
  const load=async()=>({rows:[++calls]});
  assert.deepEqual(await Promise.all([cache.get('a',load),cache.get('a',load)]),[{rows:[1]},{rows:[1]}]);
  time=11;assert.deepEqual(await cache.get('a',load),{rows:[2]});
  cache.clear();assert.deepEqual(await cache.get('a',load),{rows:[3]});
});
test('cache never persists errors or a stale inflight entry after clear', async () => {
  const cache=createCache();
  await assert.rejects(cache.get('a',()=>{throw Error('fixture')}));
  let release;const old=cache.get('a',()=>new Promise(r=>{release=r}));
  await Promise.resolve();cache.clear();
  assert.equal(await cache.get('a',()=>2),2);
  release(1);await old;
  assert.equal(await cache.get('a',()=>3),2);
});
test('cache limits keys and oversized row results', async () => {
  const cache=createCache({maxEntries:1,maxRows:1});
  await cache.get('a',()=>1);await cache.get('b',()=>2);assert.equal(await cache.get('a',()=>3),3);
  await cache.get('a',()=>3);cache.clear();
  await cache.get('a',()=>({rows:[1,2]}));assert.equal(await cache.get('a',()=>4),4);
});
