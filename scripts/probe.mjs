// 부산시 정비사업 자료에 날짜 칸이 있는지 (열쇠·전화번호는 출력하지 않아요)
const K=decodeURIComponent(process.env.SERVICE_KEY.trim());
const u='https://apis.data.go.kr/6260000/MaintenanceBusinessStatus1/getMaintenanceBusiness1?'+new URLSearchParams({ServiceKey:K,pageNo:1,numOfRows:400,resultType:'json'});
const b=JSON.parse(await(await fetch(u)).text()).response.body,A=b.items.item;console.log('칸',Object.keys(A[0]).join(', '));
for(const k of Object.keys(A[0])){if(/tel|phone|memNum/i.test(k))continue;const v=A.map(x=>String(x[k]??'')).filter(x=>/(19|20)\d\d[.\-/년]?\s?\d/.test(x));if(v.length)console.log('날짜 모양',k,v.length,v.slice(0,3).join(' | ').slice(0,120))}
