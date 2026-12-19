import {latest} from './departures.js';

const ranks={Normal:0,Elevated:0,High:1,Exceptional:2};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);

export function alertDecision(previous,report){
 if(!own(ranks,report.level)||!Number.isSafeInteger(report.end))return null;
 if(previous&&report.end<=previous.last_end)return null;
 const rank=ranks[report.level],peak=previous?.peak??0;
 return {end:report.end,peak:rank===0?0:Math.max(peak,rank),send:rank>peak};
}

export async function notifyDepartureAlerts(env,time,regions,readReport=latest){
 if(env.ALERTS_ENABLED!=='true')return [];
 if(!env.EMAIL||!env.ALERT_FROM||!env.ALERT_TO){
  console.warn('Exodus alerts enabled but email binding or addresses missing');
  return [];
 }
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS departure_alert_state (region TEXT PRIMARY KEY,last_end INTEGER NOT NULL,peak INTEGER NOT NULL)').run();
 const outcomes=[];
 for(const region of regions){
  try{
   const report=await readReport(env,region,time);
   const state=await env.DB.prepare('SELECT last_end,peak FROM departure_alert_state WHERE region=?').bind(region).first();
   const decision=alertDecision(state,report);
   if(!decision)continue;
   // Claim one evaluation per region/window; competing invocations cannot both send.
   const claim=await env.DB.prepare('INSERT INTO departure_alert_state(region,last_end,peak) VALUES(?,?,?) ON CONFLICT(region) DO UPDATE SET last_end=excluded.last_end,peak=excluded.peak WHERE departure_alert_state.last_end=?')
    .bind(region,decision.end,decision.peak,state?.last_end??-1).run();
   if(!claim.meta?.changes||!decision.send)continue;
   try{
    await env.EMAIL.send({
     from:env.ALERT_FROM,to:env.ALERT_TO,
     subject:'Orbit Watch | '+report.level.toUpperCase()+' business jet activity',
     text:['Orbit Watch — Exodus activity alert', 'Region: '+region.toUpperCase(),
      'Status: '+report.level,'Observed business jet departures: '+report.count,
      'Historical average: '+report.average.toFixed(1)+' ('+report.weeks+' matching weeks)',
      'Window ended: '+new Date(report.end).toISOString(),
      'Aggregate public-source observations only. Cause unknown; this is not a safety or evacuation warning.'].join('\n')
    });
    outcomes.push({region,status:'sent'});
   }catch{
    // Preserve the evaluated window but allow a later fresh window to retry.
    await env.DB.prepare('UPDATE departure_alert_state SET peak=? WHERE region=? AND last_end=?')
     .bind(state?.peak??0,region,decision.end).run();
    console.warn('Exodus email failed',region);
    outcomes.push({region,status:'failed'});
   }
  }catch{
   console.warn('Exodus alert evaluation failed',region);
   outcomes.push({region,status:'failed'});
  }
 }
 return outcomes;
}
