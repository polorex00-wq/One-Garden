const H=['bsjunggu','yeongdo','busanjin','suyeong','sasang'];
const t=async(u,o={})=>{const a=Date.now();try{const r=await fetch(u,{signal:AbortSignal.timeout(25000),redirect:'follow',...o});const b=await r.text();return `${r.status} ${b.length}자 ${r.url.slice(0,90)} ${Date.now()-a}ms iframe=${(b.match(/https?:\/\/eminwon[^"']{0,160}/)||[''])[0]}`}catch(e){return `실패 ${e.cause?.code||e.message} ${Date.now()-a}ms`}};
const P='/emwp/gov/mogaha/ntis/web/ofr/action/OfrAction.do',body=()=>new URLSearchParams({pageIndex:'1',jndinm:'OfrNotAncmtEJB',context:'NTIS',method:'selectListOfrNotAncmt',methodnm:'selectListOfrNotAncmtHomepage',homepage_pbs_yn:'Y',subCheck:'Y',ofr_pageSize:'10',not_ancmt_se_code:'01,04',title:'고시공고',initValue:'Y',countYn:'Y',list_gubun:'A',not_ancmt_sj:'재개발'});
try{console.log('어디서',(await (await fetch('https://api.github.com/meta',{method:'HEAD'})).status))}catch{}
const out=await Promise.all(H.map(async h=>[`== ${h}`,'https 목록 '+await t(`https://eminwon.${h}.go.kr${P}`,{method:'POST',body:body()}),'http 목록 '+await t(`http://eminwon.${h}.go.kr${P}`,{method:'POST',body:body()}),'대표 누리집 '+await t(`https://www.${h}.go.kr/`)].join('\n')));
console.log(out.join('\n'));
