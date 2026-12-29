const GU={"26260":"동래구","26470":"연제구","26410":"금정구","26230":"부산진구","26500":"수영구","26350":"해운대구","26290":"남구","26320":"북구","26710":"기장군","26440":"강서구","26530":"사상구","26380":"사하구","26170":"동구","26140":"서구","26110":"중구","26200":"영도구"};
const ORDER=["26260",...Object.keys(GU).filter(c=>c!=="26260")]; // 동래구를 맨 앞에
const kind=document.body.dataset.kind,$=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const won=v=>{const e=Math.floor(v/1e4),m=v%1e4;return[e?e+"억":"",m||!e?m.toLocaleString()+"만":""].filter(Boolean).join(" ")};
const q=new URLSearchParams(location.search);
let gu=GU[q.get("gu")]?q.get("gu"):"",type="",shown=50,data;
const TYPES={rent:["전세","월세"],silv:["분양권","입주권"]}[kind]||[];
const typeOf=r=>kind==="rent"?(r[6]?"월세":"전세"):r[6];
const chip=(v,t,on,a)=>`<button data-${a}="${v}" aria-pressed="${on}">${t}</button>`;
function controls(){
  $("#gu").innerHTML=chip("","부산 전체",!gu,"gu")+ORDER.map(c=>chip(c,GU[c],gu===c,"gu")).join("");
  $("#type").innerHTML=TYPES.length?chip("","모두",!type,"type")+TYPES.map(t=>chip(t,t,type===t,"type")).join(""):"";
}
function item(r){
  const[date,dong,apt,area,floor,price,x]=r;
  const p=kind==="rent"?(x?`${won(price)} / ${x.toLocaleString()}만`:won(price)):won(price);
  const tag=TYPES.length?`<span class="tag">${typeOf(r)}</span>`:"";
  return`<li><b>${tag}${esc(apt)}</b><span class="p">${p}</span><small>${GU[r.gu]} ${esc(dong)} · 전용 ${area.toFixed(1)}㎡(${(area/3.3058).toFixed(1)}평) · ${esc(floor)}층</small><small>${date.replaceAll("-",".")}</small></li>`;
}
function draw(){
  controls();
  const word=$("#q").value.replace(/\s/g,"").toLowerCase();
  let rows=Object.keys(GU).filter(c=>!gu||c===gu).flatMap(c=>(data.rows[c]||[]).map(r=>Object.assign(r,{gu:c})));
  rows=rows.filter(r=>(!type||typeOf(r)===type)&&(!word||(r[1]+r[2]).replace(/\s/g,"").toLowerCase().includes(word)));
  rows.sort($("#sort").value==="price"?(a,b)=>b[5]-a[5]:(a,b)=>b[0].localeCompare(a[0]));
  $("#sum").textContent=`${gu?GU[gu]:"부산 전체"} ${rows.length.toLocaleString()}건 · ${data.updated} 갱신`;
  $("#list").innerHTML=rows.slice(0,shown).map(item).join("")||'<li class="empty">조건에 맞는 거래가 없어요.</li>';
  $("#more").hidden=rows.length<=shown;
}
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!data)return;
  if("gu"in b.dataset){gu=b.dataset.gu;shown=50;history.replaceState(null,"",gu?"?gu="+gu:location.pathname)}
  else if("type"in b.dataset){type=b.dataset.type;shown=50}
  else if(b.id==="more")shown+=50;
  draw()});
$("#q").oninput=()=>{shown=50;data&&draw()};$("#sort").onchange=()=>data&&draw();
fetch(`data/${kind}.json`,{cache:"no-cache"}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{data=d;draw()}).catch(()=>{$("#sum").textContent="자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."});
