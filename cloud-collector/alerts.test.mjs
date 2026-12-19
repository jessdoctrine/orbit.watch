import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {alertDecision,notifyDepartureAlerts} from './alerts.js';
import {interval} from './departures.js';

function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 const DB={prepare(sql){const stmt=sqlite.prepare(sql);const bind=(...args)=>({
  async first(){return stmt.get(...args)??null;},
  async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}
 });return {...bind(),bind};}};
 const sent=[];
 const env={DB,ALERTS_ENABLED:'true',ALERT_FROM:'from@example.test',ALERT_TO:'to@example.test',
  EMAIL:{async send(message){sent.push(message);}}};
 const run=(end,level,regions=['la'])=>notifyDepartureAlerts(env,end,regions,async()=>({end,level,count:12,average:4,weeks:4}));
 return {env,run,sent,sqlite};
}
test('deduplicates same and sustained alerts, escalates, resets after normal',async()=>{
 const {run,sent,sqlite}=fixture();
 try{
  const t=interval;
  await run(t,'High');
  await run(t,'High');
  await run(t*2,'High');
  await run(t*3,'Unavailable');
  await run(t*4,'Exceptional');
  await run(t*5,'High');
  await run(t*6,'Elevated');
  await run(t*7,'High');
  assert.equal(sent.length,3);
  assert.match(sent[0].subject,/HIGH/);
  assert.match(sent[1].subject,/EXCEPTIONAL/);
  assert.match(sent[0].text,/Cause unknown/);
 }finally{sqlite.close();}
});
test('disabled, warmup, missing and stale windows cannot send',async()=>{
 const {run,sent,env,sqlite}=fixture();
 try{
  env.ALERTS_ENABLED='false';
  await run(interval,'Exceptional');
  env.ALERTS_ENABLED='true';
  await run(interval*2,'Collecting history');
  await run(interval*3,'Normal');
  await run(interval*2,'Exceptional');
  assert.equal(sent.length,0);
  assert.equal(alertDecision(null,{end:interval,level:'Feed offline'}),null);
 }finally{sqlite.close();}
});
test('failed email retries on next fresh window, not same window',async()=>{
 const {run,sent,env,sqlite}=fixture();
 try{
  env.EMAIL.send=async()=>{throw Error('test');};
  assert.deepEqual(await run(interval,'High'),[{region:'la',status:'failed'}]);
  env.EMAIL.send=async(message)=>{sent.push(message);};
  await run(interval,'High');
  assert.equal(sent.length,0);
  await run(interval*2,'High');
  assert.equal(sent.length,1);
 }finally{sqlite.close();}
});
test('no notification for failed collection and separate region episodes',async()=>{
 const {run,sent,sqlite}=fixture();
 try{
  await run(interval,'Exceptional',[]);
  await run(interval,'High',['la','nyc']);
  assert.equal(sent.length,2);
 }finally{sqlite.close();}
});
