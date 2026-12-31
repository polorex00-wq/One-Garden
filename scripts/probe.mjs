const K=(process.env.VWORLD_KEY||'').trim();console.log('키 길이',K.length);
const D='https://polorex00-wq.github.io',hide=s=>String(s).split(K||'~').join('***');
async function get(n,u){const t=Date.now();try{const r=await fetch(u,{headers:{referer:D+'/'},signal:AbortSignal.timeout(25000)});const b=await r.text();console.log('['+n+']',r.status,b.length,(Date.now()-t)+'ms');return b}catch(e){console.log('['+n+'] 실패',hide(e.cause?.code||e.message));return ''}}
const data=(o)=>'https://api.vworld.kr/req/data?'+new URLSearchParams({service:'data',version:'2.0',request:'GetFeature',format:'json',size:'100',page:'1',data:'LT_C_UPISUQ161',crs:'EPSG:4326',domain:D,key:K,...o});
const wfs=(o)=>'https://api.vworld.kr/req/wfs?'+new URLSearchParams({SERVICE:'WFS',REQUEST:'GetFeature',TYPENAME:'lt_c_upisuq161',VERSION:'1.1.0',MAXFEATURES:'1000',SRSNAME:'EPSG:4326',OUTPUT:'application/json',DOMAIN:D,KEY:K,...o});
let b=await get('데이터 사직',data({geomFilter:'BOX(129.05,35.18,129.08,35.21)'}));console.log(hide(b).slice(0,1800));
b=await get('데이터 이름',data({attrFilter:'dgm_nm:like:사직',geometry:'false'}));console.log(hide(b).slice(0,800));
b=await get('WFS 동래',wfs({BBOX:'35.17,129.04,35.24,129.13'}));console.log(hide(b).slice(0,1500));
