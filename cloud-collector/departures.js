import {classifyAircraft} from '../src/aircraft-types.js';
import {REGION_TIMEZONES} from '../src/patterns.js';

export const airports={la:'KVNY',nyc:'KTEB',miami:'KOPF',sf:'KSJC',london:'EGLF'};
export const interval=7200000;
const iso=t=>new Date(t).toISOString().replace('.000Z','Z');

export async function countFlights(code,end,key,request=fetch){
 const start=end-interval;
 const url=new URL('https://aeroapi.flightaware.com/aeroapi/airports/'+code+'/flights/departures');
 url.searchParams.set('start',iso(start));
 url.searchParams.set('end',iso(end));
 const ids=new Set();
 for(let page=0;page<5;page++){
  const response=await request(url.href,{headers:{'x-apikey':key},redirect:'error'});
  if(!response.ok)throw Error('Departure feed unavailable');
  const data=await response.json();
  if(!Array.isArray(data.departures))throw Error('Missing departures');
  for(const f of data.departures){
   if(f.cancelled || f.actual_off==null)continue;
   const time=Date.parse(f.actual_off);
   if(!Number.isFinite(time)||f.origin?.code_icao!==code)throw Error('Invalid departure');
   if(time<start||time>=end||classifyAircraft(f.aircraft_type)!=='business')continue;
   if(!f.fa_flight_id)throw Error('Missing flight ID');
   ids.add(f.fa_flight_id);
  }
  if(!data.links?.next){
   if(data.num_pages>page+1)throw Error('Incomplete pages');
   return ids.size;
  }
  const cursor=new URL(data.links.next,url).searchParams.get('cursor');
  if(!cursor)throw Error('Missing cursor');
  url.searchParams.set('cursor',cursor);
 }
 throw Error('Page limit exceeded');
}

export function score(region,rows,end){
 const airport=airports[region];
 const current=rows.find(r=>r.end_ms===end);
 if(!current)return {airport,end,level:'Unavailable'};
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:REGION_TIMEZONES[region],
  weekday:'short',hour:'2-digit',hourCycle:'h23'});
 const slot=t=>fmt.format(t-interval);
 const prior=rows.filter(r=>r.end_ms<end&&slot(r.end_ms)===slot(end)).slice(0,8);
 const count=current.jets;
 const result={airport,end,count,weeks:prior.length};
 if(prior.length<4)return {...result,level:'Collecting history'};
 const average=prior.reduce((n,r)=>n+r.jets,0)/prior.length;
 const ratio=count/Math.max(average,1);
 const level=count<5||ratio<1.5?'Normal':ratio<2?'Elevated':ratio<3?'High':'Exceptional';
 return {...result,level,average};
}

export async function collect(env,time){
 if(!env.AEROAPI_KEY)return [];
 const end=Math.floor(time/interval)*interval;
 const db=env.DB;
 await db.prepare('CREATE TABLE IF NOT EXISTS departures(airport TEXT, end_ms INTEGER, jets INTEGER NOT NULL, PRIMARY KEY(airport,end_ms))').run();
 const collected=[];
 for(const [region,airport] of Object.entries(airports)){
  try{
   const count=await countFlights(airport,end,env.AEROAPI_KEY);
   await db.prepare('INSERT OR REPLACE INTO departures VALUES (?,?,?)').bind(airport,end,count).run();
   collected.push(region);
  }catch{console.warn('Departure window unavailable',airport,end);}
 }
 await db.prepare('DELETE FROM departures WHERE end_ms < ?').bind(end-90*86400000).run();
 return collected;
}

export async function latest(env,region,now=Date.now()){
 const airport=airports[region];
 if(!env.AEROAPI_KEY)return {airport,level:'Feed offline'};
 const end=Math.floor((now-10*60000)/interval)*interval;
 const {results}=await env.DB.prepare('SELECT end_ms,jets FROM departures WHERE airport=? AND end_ms<=? ORDER BY end_ms DESC').bind(airport,end).all();
 return score(region,results,end);
}
