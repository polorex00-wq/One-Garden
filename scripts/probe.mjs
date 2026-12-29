const g=async(u,o)=>{try{const r=await fetch(u,{signal:AbortSignal.timeout(20000),...o});const b=Buffer.from(await r.arrayBuffer());return r.status+' '+new TextDecoder(/euc-kr/i.test((r.headers.get('content-type')||'')+b.toString('latin1',0,3000))?'euc-kr':'utf-8').decode(b)}catch(e){return 'ERR '+(e.cause?.code||e.message)}};
const hosts=['eminwon.dongnae.go.kr'];
for(const h of hosts){console.log('===== robots',(await g(`https://${h}/robots.txt`)).slice(0,300));
const t=await g(`https://${h}/emwp/jsp/ofr/OfrNotAncmtLSub.jsp?not_ancmt_se_code=01,04,05&list_gubun=&nodate_recent_mm=12`);console.log('===== list',t.length,t.replace(/\s+/g,' ').slice(0,9000));
const b=new URLSearchParams({pageIndex:'1',jndinm:'OfrNotAncmtEJB',context:'NTIS',method:'selectListOfrNotAncmt',methodnm:'selectListOfrNotAncmtHomepage',not_ancmt_mgt_no:'',homepage_pbs_yn:'Y',subCheck:'Y',ofr_pageSize:'10',not_ancmt_se_code:'01,04,05',title:'재개발',cha_dep_code_nm:'',initValue:'Y',countYn:'Y',list_gubun:'A',not_ancmt_sj:'재개발'});
const q=await g(`https://${h}/emwp/gov/mogaha/ntis/web/ofr/action/OfrAction.do`,{method:'POST',body:b});console.log('===== search',q.length,q.replace(/\s+/g,' ').slice(0,9000))}
