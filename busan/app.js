const GU={"26260":"동래구","26470":"연제구","26410":"금정구","26230":"부산진구","26500":"수영구","26350":"해운대구","26290":"남구","26320":"북구","26710":"기장군","26440":"강서구","26530":"사상구","26380":"사하구","26170":"동구","26140":"서구","26110":"중구","26200":"영도구"};
const ORDER=["26260",...Object.keys(GU).filter(c=>c!=="26260")]; // 동래구를 맨 앞에
const kind=document.body.dataset.kind,$=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const won=v=>{const e=Math.floor(v/1e4),m=v%1e4;return[e?e+"억":"",m||!e?m.toLocaleString()+"만":""].filter(Boolean).join(" ")};
const q=new URLSearchParams(location.search);
let gu=GU[q.get("gu")]?q.get("gu"):"",dong=gu&&q.get("dong")||"",view=q.get("view")==="top"?"top":"recent",days=[7,30,0].includes(+q.get("days"))&&q.has("days")?+q.get("days"):30,type="",shown=50,data;
const PERIOD={7:"최근 1주일",30:"최근 1개월",0:{trade:"최근 3개월",rent:"최근 2개월",silv:"최근 6개월"}[kind]};
const TYPES={rent:["전세","월세"],silv:["분양권","입주권"]}[kind]||[];
const typeOf=r=>kind==="rent"?(r[6]?"월세":"전세"):r[6];
const chip=(v,t,on,a)=>`<button data-${a}="${v}" aria-pressed="${on}">${t}</button>`;
const tidy=s=>String(s).replace(/\s/g,"").toLowerCase();
function controls(){
  $("#view").innerHTML=chip("recent","최근 거래",view==="recent","view")+chip("top","🏆 가격 순위 TOP 10",view==="top","view");
  $("#gu").innerHTML=chip("","부산 전체",!gu,"gu")+ORDER.map(c=>chip(c,GU[c],gu===c,"gu")).join("");
  const dongs=gu?[...new Set((data.rows[gu]||[]).map(r=>r[1]))].sort((a,b)=>a.localeCompare(b,"ko")):[];
  if(dong&&!dongs.includes(dong))dong="";
  $("#dong").hidden=!dongs.length;
  $("#dong").innerHTML=dongs.length?chip("",GU[gu]+" 전체",!dong,"dong")+dongs.map(d=>chip(esc(d),esc(d),dong===d,"dong")).join(""):"";
  // 순위에서는 전세(보증금)와 월세(다달이 내는 돈)를 섞지 않는다
  if(view==="top"&&kind==="rent"&&!type)type="전세";
  $("#type").innerHTML=TYPES.length?(view==="top"&&kind==="rent"?"":chip("","모두",!type,"type"))+TYPES.map(t=>chip(t,t,type===t,"type")).join(""):"";
  $("#days").hidden=view!=="top";
  $("#days").innerHTML=Object.entries(PERIOD).sort((a,b)=>(+a[0]||999)-(+b[0]||999)).map(([d,t])=>chip(d,t,days===+d,"days")).join("");
  $("#find").hidden=view==="top";
}
function item(r,rank){
  const[date,dong,apt,area,floor,price,x]=r;
  const p=kind==="rent"?(x?`${won(price)} / ${x.toLocaleString()}만`:won(price)):won(price);
  const tag=TYPES.length?`<span class="tag">${typeOf(r)}</span>`:"";
  return`<li${rank?` class="rk${rank<4?" rk"+rank:""}"`:""}>${rank?`<em>${rank}</em>`:""}<b>${tag}${esc(apt)}</b><span class="p">${p}</span><small>${GU[r.gu]} ${esc(dong)} · 전용 ${area.toFixed(1)}㎡(${(area/3.3058).toFixed(1)}평) · ${esc(floor)}층</small><small>${date.replaceAll("-",".")}</small></li>`;
}
function draw(){
  controls();
  const place=gu?GU[gu]+(dong?" "+dong:""):"부산 전체";
  let rows=Object.keys(GU).filter(c=>!gu||c===gu).flatMap(c=>(data.rows[c]||[]).map(r=>Object.assign(r,{gu:c})));
  rows=rows.filter(r=>(!dong||r[1]===dong)&&(!type||typeOf(r)===type));
  $("#list").classList.toggle("rank",view==="top");
  if(view==="top"){
    const from=days?new Date(Date.parse(data.updated.slice(0,10))-days*864e5).toISOString().slice(0,10):"";
    const money=r=>kind==="rent"&&type==="월세"?r[6]*1e6+r[5]:r[5],seen=new Set();
    // 한 단지에서 가장 비싼 거래 하나만 순위에 넣는다
    rows=rows.filter(r=>r[0]>from).sort((a,b)=>money(b)-money(a)||b[0].localeCompare(a[0]))
      .filter(r=>{const k=r.gu+r[1]+r[2];return!seen.has(k)&&seen.add(k)}).slice(0,10);
    const by=kind==="rent"?(type==="월세"?"월세가 높은 순서":"전세 보증금이 높은 순서"):"거래 금액이 높은 순서";
    $("#sum").textContent=`${place} · ${PERIOD[days]} · ${by} (단지마다 1건) · ${data.updated.slice(0,10)} 갱신`;
    $("#list").innerHTML=rows.map((r,i)=>item(r,i+1)).join("")||'<li class="empty">이 기간에는 거래가 없어요. 기간을 넓혀 보세요.</li>';
    $("#more").hidden=true;return;
  }
  const word=tidy($("#q").value);
  rows=rows.filter(r=>!word||tidy(r[1]+r[2]).includes(word));
  rows.sort($("#sort").value==="price"?(a,b)=>b[5]-a[5]:(a,b)=>b[0].localeCompare(a[0])||b[5]-a[5]);
  $("#sum").textContent=`${place} ${rows.length.toLocaleString()}건 · ${data.updated} 갱신`;
  $("#list").innerHTML=rows.slice(0,shown).map(r=>item(r)).join("")||'<li class="empty">조건에 맞는 거래가 없어요.</li>';
  $("#more").hidden=rows.length<=shown;
}
function remember(){
  const u=new URLSearchParams();if(view==="top"){u.set("view","top");u.set("days",days)}if(gu)u.set("gu",gu);if(dong)u.set("dong",dong);
  history.replaceState(null,"",u.size?"?"+u:location.pathname);
  // 실거래가·전월세·분양권 메뉴를 옮겨 가도 고른 동네가 이어지게
  document.querySelectorAll("nav a").forEach(a=>a.search=u.toString());
}
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!data)return;
  if("view"in b.dataset){view=b.dataset.view;if(view==="recent")type=""}
  else if("gu"in b.dataset){gu=b.dataset.gu;dong="";shown=50}
  else if("dong"in b.dataset){dong=b.dataset.dong;shown=50}
  else if("days"in b.dataset)days=+b.dataset.days;
  else if("type"in b.dataset){type=b.dataset.type;shown=50}
  else if(b.id==="more")shown+=50;
  draw();remember()});
$("#q").oninput=()=>{shown=50;data&&draw()};$("#sort").onchange=()=>data&&draw();
fetch(`data/${kind}.json`,{cache:"no-cache"}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{data=d;draw();remember()}).catch(()=>{$("#sum").textContent="자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."});
