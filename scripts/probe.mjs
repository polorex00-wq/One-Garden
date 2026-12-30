import {writeFileSync} from 'node:fs';
const K=decodeURIComponent(process.env.SERVICE_KEY.trim());
const hide=s=>s.split(K).join('***').split(encodeURIComponent(K)).join('***');
let all=[];
for(let p=1;p<=20;p++){
  const u='https://apis.data.go.kr/6260000/MaintenanceBusinessStatus1/getMaintenanceBusiness1?'+new URLSearchParams({ServiceKey:K,pageNo:p,numOfRows:100,resultType:'json'});
  let r,t;for(let i=0;i<4;i++){try{r=await fetch(u,{signal:AbortSignal.timeout(25000)});t=await r.text();break}catch(e){console.log('retry',e.cause?.code||e.name)}}
  if(!t){console.log('no answer');process.exit(1)}
  if(p==1)console.log(r.status,hide(t).slice(0,500));
  let j;try{j=JSON.parse(t)}catch{console.log('not json',r.status,hide(t).slice(0,300));process.exit(1)}
  const b=(Object.values(j)[0]?.body)||j.body||j.response?.body;let it=b?.items?.item||b?.items||[];if(!Array.isArray(it))it=[it];
  all.push(...it);console.log(p,it.length,b?.totalCount);if(it.length<100)break;
}
for(const x of all){delete x.telNo;delete x.phone}
writeFileSync('probe.json',JSON.stringify(all));
