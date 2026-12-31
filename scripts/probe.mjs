const K=(process.env.VWORLD_KEY||'').trim();console.log('키 길이',K.length);
const D='https://polorex00-wq.github.io',hide=s=>String(s).split(K||'~').join('***');
async function get(n,u){const t=Date.now();try{const r=await fetch(u,{headers:{referer:D+'/'},signal:AbortSignal.timeout(25000)});const b=await r.text();console.log('['+n+']',r.status,b.length,(Date.now()-t)+'ms');return b}catch(e){console.log('['+n+'] 실패',hide(e.cause?.code||e.message));return ''}}
const data=(o)=>'https://api.vworld.kr/req/data?'+new URLSearchParams({service:'data',version:'2.0',request:'GetFeature',format:'json',size:'100',page:'1',data:'LT_C_UPISUQ161',crs:'EPSG:4326',domain:D,key:K,...o});
const wfs=(o)=>'https://api.vworld.kr/req/wfs?'+new URLSearchParams({SERVICE:'WFS',REQUEST:'GetFeature',TYPENAME:'lt_c_upisuq161',VERSION:'1.1.0',MAXFEATURES:'1000',SRSNAME:'EPSG:4326',OUTPUT:'application/json',DOMAIN:D,KEY:K,...o});
let b='';for(let i=0;i<4;i++){b=await get('데이터 '+i,data({geomFilter:'BOX(129.05,35.18,129.08,35.21)'}));console.log(hide(b).slice(0,1500));if(b.startsWith('{'))break;await new Promise(r=>setTimeout(r,5000))}
b=await get('첫 화면','https://www.vworld.kr/');console.log(b.slice(0,120));
