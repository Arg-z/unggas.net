const assert = require('node:assert/strict');
const {test} = require('node:test');
const {storePrices} = require('../price-ingestion.cjs');
const row = {commodity:'telur',price:25000,unit:'kg',region:'Audit',price_type:'konsumen',source_name:'Fixture',source_url:'https://example.com',observed_at:'2020-01-01'};
function fixture(fail=false) {
  const calls=[];let released=false;
  const client={query:async (sql,params)=>{calls.push({sql,params});if(fail&&sql.startsWith('INSERT INTO prices'))throw Error('write failed');return {rowCount:params?.length/8||0}},release:()=>{released=true}};
  return {db:{connect:async()=>client},calls,released:()=>released};
}
test('batch price ingestion commits observations and success log together',async()=>{
 const f=fixture();assert.equal(await storePrices(f.db,[row,{...row,region:'Other'},row],'Fixture'),2);
 assert.deepEqual(f.calls.map(x=>x.sql.split(' ')[0]),['BEGIN','INSERT','UPDATE','INSERT','COMMIT']);assert.equal(f.calls[1].params.length,16);assert.equal(f.released(),true);
});
test('invalid and conflicting rows reject before transaction; write errors roll back',async()=>{
 const f=fixture(true);await assert.rejects(storePrices(f.db,[{...row,unit:'ekor'}],'Fixture'));await assert.rejects(storePrices(f.db,[row,{...row,price:123}],'Fixture'));assert.equal(f.calls.length,0);
 await assert.rejects(storePrices(f.db,[row],'Fixture'),/write failed/);assert.equal(f.calls.at(-1).sql,'ROLLBACK');assert.equal(f.released(),true);
});
