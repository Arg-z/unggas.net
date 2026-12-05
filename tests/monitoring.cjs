const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createMetrics,pruneSyncLogs} = require('../monitoring.cjs');
const {EventEmitter} = require('node:events');
test('HTTP metrics aggregate route templates without URLs or authorization',()=>{
 let now=0;const logs=[];const m=createMetrics({clock:()=>now,write:x=>logs.push(x),maxRoutes:1});
 const req={url:'/path?secret=abc',headers:{authorization:'secret'},route:{path:'/path/:id'}};
 const res=new EventEmitter();res.statusCode=200;m.middleware(req,res,()=>{});now=26;res.emit('finish');
 m.record('/second',500,100);const report=m.flush();
 assert.equal(report.routes['/path/:id'].requests,1);assert.equal(report.routes.other.status['5xx'],1);assert.equal(report.routes['/path/:id'].latency[2],1);
 assert.equal(JSON.stringify(logs).includes('secret'),false);assert.deepEqual(m.flush().routes,{});
});
test('retention uses bounded batches and returns deleted count',async()=>{
 const db={query:async(sql)=>{assert.match(sql,/90 days/);assert.match(sql,/LIMIT 5000/);return {rowCount:2}}};assert.equal(await pruneSyncLogs(db),2);
});
