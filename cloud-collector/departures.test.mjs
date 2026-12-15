import test from 'node:test';
import assert from 'node:assert/strict';
import {score,countFlights,interval} from './departures.js';
const end=Date.UTC(2026,11,15,12);
const history=[1,2,3,4].map(i=>({end_ms:end-i*7*86400000,jets:4}));
function rating(jets,prior=history){
 return score('la',[{end_ms:end,jets},...prior],end).level;
}
test('bands and minimum volume',()=>{
 assert.deepEqual([5,6,8,12].map(n=>rating(n)),['Normal','Elevated','High','Exceptional']);
 assert.equal(rating(4,history.map(r=>({...r,jets:0}))),'Normal');
});
test('missing and mismatched slots stay gray',()=>{
 assert.equal(score('la',history,end).level,'Unavailable');
 assert.equal(rating(20,[...history.slice(1),{end_ms:end-interval,jets:0}]),'Collecting history');
});
test('unique departures across pages, half-open interval, jet type filter',async()=>{
 const flight={fa_flight_id:'1',origin:{code_icao:'KVNY'},aircraft_type:'GLF5',actual_off:new Date(end-interval).toISOString()};
 let page=0;
 const source=async()=>Response.json({departures:[flight,{...flight,fa_flight_id:'2',actual_off:new Date(end).toISOString()},
 {...flight,fa_flight_id:'3',aircraft_type:'B738'},{...flight,fa_flight_id:'4',actual_off:null}],
 links:{next:page++?null:'?cursor=2'}});
 assert.equal(await countFlights('KVNY',end,'test',source),1);
 assert.equal(page,2);
});
test('partial feeds cannot trigger alerts',async()=>{
 await assert.rejects(countFlights('KVNY',end,'test',async()=>Response.json({departures:[],links:{next:'?cursor=2'}})));
 await assert.rejects(countFlights('KVNY',end,'test',async()=>new Response(null,{status:429})));
});
