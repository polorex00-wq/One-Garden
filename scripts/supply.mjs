// 단지·면적마다 진짜 공급면적(전유 + 주거공용)을 건축물대장에서 찾아 data/supply.json 에 모아요.
// 한 번 찾은 값은 바뀌지 않으니 다시 받지 않고, 새로 나온 단지만 찾아요. 못 찾으면 페이지에서 전용 평당가를 써요.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { BUSAN, baseDong, ROOT } from './config.mjs';

const KEY = process.env.SERVICE_KEY; if (!KEY) process.exit(0);
const FILE = new URL('data/supply.json', ROOT), A = 'https://apis.data.go.kr/1613000/';
const db = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { c: {} };
const kst = new Date(Date.now() + 9 * 3600e3), today = kst.toISOString().slice(0, 10);
if (process.env.GITHUB_EVENT_NAME === 'push' && db.day === today) { console.log('공급면적은 오늘 이미 확인했어요'); process.exit(0); }
const LIMIT = +process.env.SUPPLY_CALLS || 7000, UNTIL = Date.now() + (+process.env.SUPPLY_MIN || 18) * 60e3;
let calls = 0, bad = 0, stop = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tag = (x, t) => (x.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1]?.trim() || '';
async function get(service, q) {
  for (let t = 0; t < 3 && !stop; t++) {
    if (++calls > LIMIT) { stop = '오늘 몫을 다 썼어요'; break; }
    if (Date.now() > UNTIL) { stop = '시간이 다 됐어요'; break; }
    try {
      const r = await fetch(`${A}${service}?serviceKey=${encodeURIComponent(KEY)}&${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(25000) }), x = await r.text();
      const code = tag(x, 'resultCode') || tag(x, 'returnReasonCode');
      if (/^0*$/.test(code) && code) { bad = 0; return x; }
      if (['20', '22', '30', '31'].includes(code)) { stop = `국토부 응답 ${code}`; break; }
    } catch {}
    if (++bad >= 24) stop = '국토부에 연결되지 않아요';
    await sleep(1000 * (t + 1));
  }
  return null;
}
async function pool(list, n, run) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length && !stop) await run(list[i++]); })); }

// 1. 최근 넉 달 매매·전월세에 나온 단지의 번지와 전용면적
const yms = [0, 1, 2, 3].map(i => new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - i, 1)).toISOString().slice(0, 7).replace('-', ''));
const items = [], jobs = BUSAN.regions.flatMap(r => yms.flatMap(ym => [['RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev', r.code, ym], ['RTMSDataSvcAptRent/getRTMSDataSvcAptRent', r.code, ym]]));
await pool(jobs, 4, async ([s, code, ym]) => {
  for (let p = 1; p < 9; p++) {
    const x = await get(s, { LAWD_CD: code, DEAL_YMD: ym, numOfRows: 1000, pageNo: p }); if (!x) return;
    for (const it of x.split('<item>').slice(1)) items.push([code, tag(it, 'umdNm'), tag(it, 'aptNm'), +tag(it, 'excluUseAr'), tag(it, 'jibun'), tag(it, 'umdCd'), s.includes('Trade')]);
    if (p * 1000 >= +tag(x, 'totalCount')) break;
  }
});
const umd = new Map(); for (const i of items) if (i[5]) umd.set(`${i[0]}|${i[1]}`, i[5]);
const need = new Map();
for (const [code, dong, apt, area, jibun, , trade] of items) {
  const k = `${code}|${baseDong(dong)}|${apt}`, cd = umd.get(`${code}|${dong}`), m = jibun.match(/^(산)?\s*(\d+)(?:-(\d+))?$/);
  if (!cd || !m || !area) continue;
  if (!need.has(k)) need.set(k, { k, code, cd, san: m[1] ? 1 : 0, bun: m[2].padStart(4, '0'), ji: (m[3] || '').padStart(4, '0'), areas: new Set(), n: 0 });
  const o = need.get(k); o.areas.add(area.toFixed(2)); o.n += trade ? 3 : 1;
}
// 2. 건축물대장: 한 집의 전유면적 + 계단·복도·벽체 같은 주거공용면적. 주차장·관리실·대피소 등은 공급면적이 아니라서 빼요
const HOME = /계단|복도|벽체|벽채|승강|엘리베|엘레베|E\/?V|ELEV|홀|현관|로비|주거\s*공용|세대\s*공용|코어|코아|HALL|전실|외벽|통로/i, NOT = /주차|기계|전기|발전|펌프|대피|관리|경비|노인|경로|보육|놀이|주민|커뮤|운동|체육|독서|창고|상가|판매|근린|피트|PIT|정화|저수|물탱크|화장실|변소|쓰레기|MDF|엠디에프|방재|피난|수위|보일러|보이라|중앙공급|부대|복리|집회|변전|기전|통신|설비|발코니|공조|회의|한전|용도별|전체공유/i;
const wait = d => (Date.parse(today) - Date.parse(d)) / 864e5;
const todo = [...need.values()].filter(o => { const c = db.c[o.k]; const miss = [...o.areas].filter(a => !c?.a[a]); return miss.length && (!c || wait(c.t) >= 30 || miss.some(a => !(c.x || []).includes(a))); }).sort((a, b) => b.n - a.n);
console.log('단지', need.size, '· 새로 찾을 단지', todo.length, '· 여기까지 호출', calls);
const mid = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
const odd = new Map(); let size = 1000, done = 0, hit = 0, shown = 0;
await pool(todo, 5, async o => {
  const q = { sigunguCd: o.code, bjdongCd: o.cd, platGbCd: o.san, bun: o.bun, ji: o.ji, numOfRows: size };
  const got = new Map(), pages = new Set(); let total = 0, last = 1, per = size;
  const read = async p => {
    const x = await get('BldRgstHubService/getBrExposPubuseAreaInfo', { ...q, pageNo: p }); if (!x) return false;
    const L = x.split('<item>').slice(1); pages.add(p);
    if (p === 1) { total = +tag(x, 'totalCount'); per = Math.max(1, L.length); if (L.length < total && L.length < size) { size = Math.min(size, L.length); q.numOfRows = L.length; } last = Math.ceil(total / per) || 1; }
    const U = []; for (const z of L) { const id = tag(z, 'mgmBldrgstPk'); if (!U.length || U[U.length - 1].id !== id) U.push({ id, r: [] }); U[U.length - 1].r.push(z); }
    if (p > 1) U.shift(); if (p < last) U.pop(); // 쪽 경계에서 잘린 집은 빼요
    for (const { r } of U) {
      const own = r.filter(z => tag(z, 'exposPubuseGbCd') === '1'); if (own.length !== 1) continue;
      const area = +tag(own[0], 'area'); let pub = 0, vague = 0;
      for (const z of r) if (tag(z, 'exposPubuseGbCd') === '2') {
        const w = `${tag(z, 'etcPurps')} ${/아파트|부대|기타|공동주택/.test(tag(z, 'mainPurpsCdNm')) ? '' : tag(z, 'mainPurpsCdNm')}`;
        if (tag(z, 'mainAtchGbCd') !== '1' && HOME.test(w) && !NOT.test(w)) pub += +tag(z, 'area');
        else if (tag(z, 'mainAtchGbCd') !== '1' && !NOT.test(w)) vague += +tag(z, 'area'), odd.set(w.trim(), (odd.get(w.trim()) || 0) + 1);
      }
      const rate = area / (area + pub); if (!pub || vague > area * .02 || rate < .66 || rate > .85) continue; // 이름이 애매한 공용면적이 있거나 비율이 이상하면 쓰지 않아요
      const k = area.toFixed(2); if (!got.has(k)) got.set(k, []); got.get(k).push(area + pub);
    }
    return true;
  };
  // 임대 계약은 59.98㎡를 59㎡로 잘라 신고하기도 해요
  const near = a => got.has(a) ? a : [...got.keys()].find(k => Math.abs(k - a) <= .06) || (/\.00$/.test(a) ? [...got.keys()].find(k => Math.floor(k) === +a) : undefined);
  if (!await read(1)) return;
  const max = Math.min(last, per >= 500 ? 8 : 24);
  for (let i = 1; i < max && [...o.areas].some(a => !near(a)); i++) { let p = 1 + Math.round(i * (last - 1) / (max - 1 || 1)); while (pages.has(p) && p < last) p++; if (pages.has(p)) continue; if (!await read(p)) break; }
  if (stop) return;
  const c = db.c[o.k] ||= { a: {} }; c.t = today; const x = [];
  for (const a of o.areas) { const n = near(a); if (n) { c.a[a] = Math.round(mid(got.get(n)) * 100) / 100; hit++; } else if (!c.a[a]) x.push(a); }
  if (x.length) c.x = x; else delete c.x;
  done++; if (shown++ < 12) console.log(o.k, '전체', total, '쪽', pages.size, JSON.stringify(c.a), x.length ? `못 찾음 ${x}` : '');
});
db.day = today; db.left = todo.length - done;
writeFileSync(FILE, JSON.stringify(db));
const all = [...need.values()], ok = all.reduce((s, o) => s + [...o.areas].filter(a => db.c[o.k]?.a[a]).length, 0), tot = all.reduce((s, o) => s + o.areas.size, 0);
console.log('공급면적', done, '단지 확인, 찾은 면적', hit, '· 지금까지', ok, '/', tot, '· 남은 단지', db.left, '· 호출', calls, '· 한 쪽', size, stop);
console.log('분류하지 못한 공용 이름:', [...odd].sort((a, b) => b[1] - a[1]).slice(0, 40).map(v => v.join(' ')).join(' / '));
