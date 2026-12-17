const icons={Normal:'🟢',Elevated:'🟡',High:'🟠',Exceptional:'🔴'};
let revision=0;
export async function showDepartures(region){
 const id=++revision;
 const box=document.querySelector('#departure-status');
 box.setAttribute('role','status');
 box.textContent='Checking departures…';
 try{
  const response=await fetch('/api/departures/'+region);
  if(!response.ok)throw Error();
  const d=await response.json();
  if(id!==revision)return;
  const title=document.createElement('h2');
  title.textContent=(icons[d.level]||'⚪')+' '+d.airport+' · '+d.level;
  box.replaceChildren(title);
  if(d.count==null)return;
  const detail=document.createElement('p');
  const date=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const baseline=d.average==null?d.weeks+' of 4 matching weeks collected':
    'Usual average '+d.average.toFixed(1)+' over '+d.weeks+' matching weeks';
  detail.textContent=d.count+' business jet departures · '+baseline+' · '+date(d.end-7200000)+' – '+date(d.end);
  box.append(detail);
  if(d.level==='High'||d.level==='Exceptional'){
   const warning=document.createElement('p');
   warning.textContent=d.level==='Exceptional'?'Unusual activity alert · cause unknown':'High activity alert · cause unknown';
   warning.style.color=d.level==='Exceptional'?'#ef4444':'#f97316';
   warning.style.fontWeight='600';
   box.append(warning);
  }
 }catch{if(id===revision)box.textContent='⚪ Departure feed unavailable';}
}
