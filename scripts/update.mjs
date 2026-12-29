// 국토교통부 아파트 매매 실거래가 → data/data.json, data/h/*.json
// GitHub Actions가 매일 새벽 실행해요. 지역은 config.json 에서 읽어요.
// 직접 실행: SERVICE_KEY=... node scripts/update.mjs
import { writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { loadConfig, BUSAN, groupOf, short, baseDong, ROOT } from './config.mjs';

// AREA=busan 이면 부산 16개 구·군을 .busan-full/ 에 모아요 (저장소에는 넣지 않고 GitHub Actions 보관함에 둬요)
const ALL = process.env.AREA === 'busan';
// KIND: trade 매매 / jeonse 전세 / wolse 월세 / silv 분양권·입주권 (매매가 아닌 것은 부산 전체에서만 써요)
const KIND = ALL ? process.env.KIND || 'trade' : 'trade', RENT = KIND === 'jeonse' || KIND === 'wolse';
const cfg = loadConfig(ALL ? BUSAN : null);
if (!cfg.ready) { console.log('config.json 이 아직 비어 있어서 실거래가는 건너뛰어요. (설정 도우미로 만든 config.json 을 올려 주세요)'); process.exit(0); }
const KEY = process.env.SERVICE_KEY;
if (!KEY) { console.log('::error::SERVICE_KEY 가 없어요. Settings → Secrets and variables → Actions 에 공공데이터포털 인증키를 SERVICE_KEY 이름으로 넣어 주세요.'); process.exit(1); }

// 공공데이터포털 '아파트 매매 실거래가 자료'와 '…상세 자료' 중 활용신청한 쪽을 자동으로 써요
const APIS = KIND !== 'trade' ? [`https://apis.data.go.kr/1613000/${RENT ? 'RTMSDataSvcAptRent/getRTMSDataSvcAptRent' : 'RTMSDataSvcSilvTrade/getRTMSDataSvcSilvTrade'}`] : process.env.RTMS_API ? [process.env.RTMS_API] : [
  'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev',
  'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade',
];
let API = APIS[0], apiFixed = APIS.length === 1;
const MONTHS = 37;          // 전고점 계산용 약 3년
const LIST_DAYS = KIND === 'silv' ? 180 : 90;       // 목록에 보여 줄 기간
const SPARK_DAYS = 365;     // 카드 속 작은 그래프 기간
const FROM_YM = process.env.FROM_YM || '200601'; // 상세 그래프 '전체' 시작 (국토부 자료는 2006년부터)
const CACHE_AFTER = 24;     // 이보다 오래된 달은 한 번 받아 data/cache 에 보관하고 다시 받지 않아요
const H_FILES = ALL ? (KIND === 'silv' ? 16 : 128) : 16;         // 상세 그래프 자료를 나눠 담는 파일 수 (data/h/0~15.json)

const DATA = new URL(ALL ? `.busan-full/${KIND === 'trade' ? '' : `${KIND}/`}` : 'data/', ROOT);
// 전세와 월세는 같은 자료에서 나와요. 받은 자료는 함께 쓰고, 월세는 방금 받은 것을 그대로 읽어요 (REUSE)
const CACHE = ALL && KIND !== 'trade' ? new URL(`.busan-full/cache-${RENT ? 'rent' : 'silv'}/`, ROOT) : new URL('cache/', DATA);
const REUSE = process.env.REUSE === '1';
mkdirSync(DATA, { recursive: true });
mkdirSync(CACHE, { recursive: true });
// 디자인만 고쳐 올린 날에는, 오늘 이미 받은 자료를 다시 받지 않아요. 자료 모양을 바꾸면 DATA_V 를 올려 주세요
const DATA_V = 1;
if (process.env.GITHUB_EVENT_NAME === 'push') {
  try {
    const d = JSON.parse(readFileSync(new URL('data.json', DATA), 'utf8')), day = t => Math.floor((t + 9 * 3600e3) / 864e5);
    const areas = JSON.stringify(cfg.groups.map(g => g.name)) === JSON.stringify(d.groups);
    if (areas && (d.v || 1) === DATA_V && day(Date.parse(d.updated)) === day(Date.now())) { console.log('오늘 자료를 이미 받아서 건너뛰어요:', d.updated); process.exit(0); }
  } catch {}
}
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function monthList(limit) {
  const now = new Date(Date.now() + 9 * 3600e3); // KST
  const out = [];
  for (let i = 0; ; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const ym = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}`;
    if (ym < FROM_YM || (limit && i >= limit)) break;
    out.push(ym);
  }
  return out;
}

const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? m[1].trim() : ''; };
const ERR = { '30': '인증키가 등록되지 않았어요 (SERVICE_KEY 를 확인해 주세요)', '22': '오늘 쓸 수 있는 호출 수를 넘었어요', '20': '이 API 활용신청이 안 돼 있어요', '31': '인증키 사용 기간이 끝났어요' };

async function fetchMonth(lawd, ym) {
  if (apiFixed) return fetchMonth1(lawd, ym);
  let last;
  for (const api of APIS) {
    API = api;
    try { const r = await fetchMonth1(lawd, ym); apiFixed = true; console.log('사용하는 API:', api.split('/')[4]); return r; } catch (e) { last = e; }
  }
  throw last;
}
async function fetchMonth1(lawd, ym) {
  const items = [];
  for (let page = 1; page < 50; page++) {
    const url = `${API}?serviceKey=${encodeURIComponent(KEY)}&LAWD_CD=${lawd}&DEAL_YMD=${ym}&numOfRows=1000&pageNo=${page}`;
    let xml = '';
    for (let t = 0; t < 4; t++) {
      try { const r = await fetch(url); xml = await r.text(); if (r.ok && xml.includes('<resultCode>')) break; } catch (e) { xml = String(e); }
      await sleep(1500 * (t + 1));
    }
    const code = tag(xml, 'resultCode') || (xml.match(/<returnReasonCode>(\d+)/) || [])[1];
    if (code !== '000' && code !== '00') throw new Error(`${lawd} ${ym}: ${ERR[code] || tag(xml, 'resultMsg') || tag(xml, 'returnAuthMsg') || xml.slice(0, 200)}`);
    for (const p of xml.split('<item>').slice(1)) {
      items.push({
        apt: tag(p, 'aptNm') || tag(p, '아파트'), dong: tag(p, 'umdNm') || tag(p, '법정동'),
        area: +(tag(p, 'excluUseAr') || tag(p, '전용면적')), floor: +(tag(p, 'floor') || tag(p, '층')),
        price: +(tag(p, 'dealAmount') || tag(p, '거래금액')).replace(/,/g, ''), year: +(tag(p, 'buildYear') || tag(p, '건축년도')),
        date: `${tag(p, 'dealYear') || tag(p, '년')}-${pad(tag(p, 'dealMonth') || tag(p, '월'))}-${pad(tag(p, 'dealDay') || tag(p, '일'))}`,
        ...(RENT ? { price: +tag(p, 'deposit').replace(/,/g, ''), mon: +tag(p, 'monthlyRent').replace(/,/g, '') || 0, renew: tag(p, 'contractType') === '갱신' } : {}),
        ...(KIND === 'silv' ? { member: tag(p, 'ownershipGbn').startsWith('입') } : {}),
        direct: (tag(p, 'dealingGbn') || tag(p, '거래유형')) === '직거래', cancelled: (tag(p, 'cdealType') || tag(p, '해제여부')) === 'O',
      });
    }
    if (page * 1000 >= +tag(xml, 'totalCount')) break;
  }
  return items;
}

// ── 1. 받기 (오래된 달은 보관본 사용) ──
const recentMonths = new Set(monthList(MONTHS));
const full = [];
let fresh = 0, fails = 0;
// 보관본을 쓰는 달인지. 부산 전체는 최근 4개월만 매일 받고, 나머지는 20일에 한 번씩 돌아가며 다시 받아요
const today = Math.floor((Date.now() + 9 * 3600e3) / 864e5);
const useSaved = i => REUSE ? true : ALL ? i >= 4 && (today + i) % 20 !== 0 : i >= CACHE_AFTER;
const jobs = [];
for (const { code: lawd, name } of cfg.regions) {
  const list = monthList(ALL ? MONTHS : 0);
  console.log(`${name || lawd}: ${list.length}개월`);
  list.forEach((ym, i) => jobs.push({ lawd, ym, i, file: new URL(`${lawd}_${ym}.json`, CACHE) }));
}
async function get(j) {
  const saved = existsSync(j.file);
  if (saved && useSaved(j.i)) { j.items = JSON.parse(readFileSync(j.file, 'utf8')); return; }
  if (ALL && fresh === 0 && fails >= 12) { if (saved) j.items = JSON.parse(readFileSync(j.file, 'utf8')); return; } // 연결이 막힌 날
  try { j.items = await fetchMonth(j.lawd, j.ym); fresh++; }
  catch (e) {
    if (++fails <= 3) console.log(`::warning::${e.message}`);
    if (!ALL && fresh === 0 && fails >= 3) { console.log(`::error::국토부 자료를 받지 못했어요: ${e.message}`); process.exit(1); }
    if (ALL && saved) j.items = JSON.parse(readFileSync(j.file, 'utf8')); // 못 받은 달은 지난 자료 그대로
    return;
  }
  if (ALL || j.i >= CACHE_AFTER) writeFileSync(j.file, JSON.stringify(j.items));
  await sleep(100);
}
let next = 0;
await Promise.all(Array.from({ length: ALL ? 4 : 1 }, async () => { while (next < jobs.length) await get(jobs[next++]); }));
if (ALL && !fresh && !REUSE) { console.log('::error::부산 전체 자료를 새로 받지 못했어요. 지난번 자료를 그대로 써요.'); process.exit(1); }
if (ALL && jobs.filter(j => !j.items).length > 10) { console.log(`::error::빠진 달이 ${jobs.filter(j => !j.items).length}개라서 새 자료를 쓰지 않아요.`); process.exit(1); }
if (ALL && jobs.some(j => !j.items)) console.log(`::warning::빠진 달 ${jobs.filter(j => !j.items).length}개`);
for (const { lawd, ym, items = [] } of jobs) {
  for (const x of items) {
    const dong = baseDong(x.dong);
    const g = groupOf(cfg, lawd, dong);
    if (g < 0) continue;
    if (RENT && (KIND === 'jeonse') !== !x.mon) continue;
    if (KIND === 'wolse') { full.push({ ...x, price: x.mon, dep: x.price, dong, lawd, g, ym }); continue; } // 월세는 다달이 내는 돈을 기준으로
    full.push({ ...x, dong, lawd, g, ym });
  }
}
const all = full.filter(x => recentMonths.has(x.ym));
console.log('받은 거래', all.length, '(전체', full.length, '건, 새로 받은 달', fresh, ', 실패', fails, ')');
if (!all.length) { console.log('::error::최근 3년 거래가 0건이에요. config.json 의 지역 코드와 동 이름(법정동)을 확인해 주세요.'); process.exit(1); }

const dayNo = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
for (const x of full) { x.day = dayNo(x.date); x.key = `${x.lawd}|${x.dong}|${x.apt}|${Math.round(x.area)}`; }
full.sort((a, b) => a.day - b.day);
all.sort((a, b) => a.day - b.day);

// ── 2. 전고점: 같은 단지·같은 면적에서 그날 이전(최근 3년)까지 해제 안 된 거래 최고가 ──
const best = new Map();
for (let i = 0; i < all.length;) {
  let j = i; while (j < all.length && all[j].day === all[i].day) j++;
  for (let k = i; k < j; k++) all[k].prevMax = best.get(all[k].key) || 0;
  for (let k = i; k < j; k++) if (!all[k].cancelled) best.set(all[k].key, Math.max(best.get(all[k].key) || 0, all[k].price));
  i = j;
}
const latest = Math.max(...all.map(x => x.day));
const recent = all.filter(x => x.day > latest - LIST_DAYS).sort((a, b) => b.day - a.day || b.price - a.price);

// ── 3. 동 좌표 (지도 이름표 자리). config.coords → 보관본 → 오픈스트리트맵 검색 순서 ──
const COORDS = ALL ? new URL('data/busan-coords.json', ROOT) : new URL('coords.json', DATA);
const saved = existsSync(COORDS) ? JSON.parse(readFileSync(COORDS, 'utf8')) : {};
const pts = [], pIdx = new Map();
for (const x of recent) {
  const k = `${x.lawd}|${x.dong}`;
  if (!pIdx.has(k)) { pIdx.set(k, pts.length); pts.push([x.dong, x.g, 0, 0, x.lawd]); }
}
async function geocode(lawd, dong) {
  const r = cfg.regions.find(r => r.code === lawd) || {};
  const qs = [`${r.name} ${dong}`, `${short(r.name)} ${dong}`];
  if (/동$/.test(dong)) qs.push(`${r.name} ${dong}1가`, `${r.name} ${dong}2가`); // '토성동1가'처럼 나뉜 동
  if (/리$/.test(dong)) qs.push(`${r.name} ${dong.split(' ').pop()}`);
  for (const q of qs) {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&accept-language=ko&q=${encodeURIComponent(q)}`,
        { headers: { 'User-Agent': 'apt-market-template/1.0 (github actions)' } });
      const j = await res.json();
      if (j[0]) return [+(+j[0].lat).toFixed(5), +(+j[0].lon).toFixed(5)];
    } catch {}
    await sleep(1100); // 오픈스트리트맵 규칙: 1초에 한 번
  }
  return null;
}
let geo = 0;
for (const p of pts) {
  const k = `${p[4]}|${p[0]}`;
  const c = cfg.coords[p[0]] || cfg.coords[k] || saved[k];
  if (c) { p[2] = +c[0]; p[3] = +c[1]; continue; }
  if (geo < (ALL ? 250 : 80)) { const g = await geocode(p[4], p[0]); geo++; if (g) { saved[k] = g; p[2] = g[0]; p[3] = g[1]; } await sleep(1100); }
}
// 못 찾은 동은 같은 지역 이름표 근처에 둥글게 놓아요
const known = pts.filter(p => p[2]);
pts.filter(p => !p[2]).forEach((p, n) => {
  const near = known.filter(q => q[1] === p[1]).length ? known.filter(q => q[1] === p[1]) : known;
  const c = near.length ? [near.reduce((s, q) => s + q[2], 0) / near.length, near.reduce((s, q) => s + q[3], 0) / near.length]
    : cfg.map && cfg.map.lat ? [+cfg.map.lat, +cfg.map.lng] : [37.5665, 126.978];
  const a = n * 2.4, rr = 0.006 + 0.002 * n;
  p[2] = +(c[0] + Math.sin(a) * rr).toFixed(5); p[3] = +(c[1] + Math.cos(a) * rr * 1.25).toFixed(5);
});
writeFileSync(COORDS, JSON.stringify(saved, null, 0));
if (geo) console.log('동 좌표 새로 찾음', geo, '곳');

// ── 4. 목록 (data.json) ──
const flagOf = x => (x.direct ? 1 : 0) + (x.cancelled ? 2 : 0) + (x.renew ? 4 : 0) + (x.member ? 8 : 0); // 직거래, 해제, 갱신 계약, 입주권
const base = latest - LIST_DAYS + 1;
const apts = [], aIdx = new Map();
const D = recent.map(x => {
  if (!aIdx.has(x.apt)) { aIdx.set(x.apt, apts.length); apts.push(x.apt); }
  return [pIdx.get(`${x.lawd}|${x.dong}`), aIdx.get(x.apt), Math.round(x.area * 100) / 100, x.floor, x.price, x.day - base, x.year, flagOf(x), KIND === 'wolse' ? 0 : x.prevMax, ...(KIND === 'wolse' ? [x.dep] : [])];
});
const keyOf = x => `${aIdx.get(x.apt)}|${pIdx.get(`${x.lawd}|${x.dong}`)}|${Math.round(x.area)}`;
const need = new Set(recent.map(x => x.key));

// 1년 작은 그래프
const S = {}, byKey = new Map();
for (const x of all) if (need.has(x.key) && !x.cancelled && x.day > latest - SPARK_DAYS) { if (!byKey.has(x.key)) byKey.set(x.key, { x, v: [] }); byKey.get(x.key).v.push([x.day, x.price]); }
for (const { x, v } of byKey.values()) {
  const step = Math.max(1, Math.ceil(v.length / 10)), o = [];
  for (let k = 0; k < v.length; k += step) o.push(v[k]);
  if (o[o.length - 1] !== v[v.length - 1]) o.push(v[v.length - 1]);
  const f = [v.length]; let pd = 0; for (const p of o) { f.push(p[0] - pd, p[1]); pd = p[0]; }
  S[keyOf(x)] = f;
}

// 전체 거래 기록 (카드를 누르면 펼쳐지는 상세 그래프용)
const H = {}, hist = new Map();
for (const x of full) if (need.has(x.key)) { if (!hist.has(x.key)) hist.set(x.key, []); hist.get(x.key).push(x); }
for (const v of hist.values()) {
  const f = [v.length]; let pd = base;
  for (const x of v) { f.push(x.day - pd, x.price, x.floor, flagOf(x), ...(KIND === 'wolse' ? [x.dep] : [])); pd = x.day; }
  H[keyOf(v[0])] = f;
}

// 지역별 평당 가격 흐름: 달마다 [달, 평당 가격(만원)의 가운데 값, 거래 수]. 맨 앞은 전체
const median = v => { v.sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const flow = L => {
  const by = new Map();
  for (const x of L) if (!x.cancelled && !x.direct && !x.renew && x.area > 0) { if (!by.has(x.ym)) by.set(x.ym, []); by.get(x.ym).push(x.price / (x.area * .4)); }
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([ym, v]) => [+ym, Math.round(median(v)), v.length]);
};
// 오르는지 내리는지: 같은 단지·같은 면적끼리만 견줘요. 신고가 끝난 최근 3개월 평균 ÷ 그 앞 3개월 평균
const doneMonths = monthList(7).slice(1), mNew = new Set(doneMonths.slice(0, 3)), mOld = new Set(doneMonths.slice(3, 6));
const trend = L => {
  const by = new Map();
  for (const x of L) if (!x.cancelled && !x.direct && !x.renew && (mNew.has(x.ym) || mOld.has(x.ym))) { if (!by.has(x.key)) by.set(x.key, [0, 0, 0, 0]); const v = by.get(x.key), k = mNew.has(x.ym) ? 0 : 2; v[k] += x.price; v[k + 1]++; }
  const r = [...by.values()].filter(v => v[1] && v[3]).map(v => (v[0] / v[1]) / (v[2] / v[3]) - 1);
  return [r.length ? Math.round(median(r) * 1000) / 10 : 0, r.length]; // [가운데 값(%), 견준 단지·면적 수]
};
const C = [trend(all), ...cfg.groups.map((_, g) => trend(all.filter(x => x.g === g)))];
// 전세가율: 같은 단지·같은 면적의 최근 3개월 새 전세 평균 ÷ 최근 6개월 매매 평균. 상세 그래프에 겹쳐 그릴 매매 월평균도 담아요
let R, K, M;
if (KIND === 'jeonse') {
  const TC = new URL('.busan-full/cache/', ROOT), trade = new Map(), half = new Set(monthList(6)), q3 = new Set(monthList(3));
  for (const { code } of cfg.regions) for (const ym of monthList(MONTHS)) {
    const f = new URL(`${code}_${ym}.json`, TC); if (!existsSync(f)) continue;
    for (const x of JSON.parse(readFileSync(f, 'utf8'))) if (!x.cancelled && !x.direct) {
      const k = `${code}|${baseDong(x.dong)}|${x.apt}|${Math.round(x.area)}`; if (!need.has(k)) continue;
      if (!trade.has(k)) trade.set(k, {}); const t = trade.get(k); (t[ym] ||= []).push(x.price);
    }
  }
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length, js = new Map(); K = {}; M = {};
  for (const x of all) if (need.has(x.key) && q3.has(x.ym) && !x.cancelled && !x.renew) { if (!js.has(x.key)) js.set(x.key, { x, v: [] }); js.get(x.key).v.push(x.price); }
  const ratios = [];
  for (const x of new Map(recent.map(x => [x.key, x])).values()) {
    const t = trade.get(x.key); if (!t) continue;
    M[keyOf(x)] = Object.keys(t).sort().flatMap(ym => [+ym, Math.round(mean(t[ym]))]);
    const v = Object.keys(t).filter(ym => half.has(ym)).flatMap(ym => t[ym]); if (!v.length) continue;
    const m = mean(v), j = js.get(x.key); K[keyOf(x)] = Math.round(m);
    if (j) ratios.push({ g: x.g, p: pIdx.get(`${x.lawd}|${x.dong}`), r: mean(j.v) / m });
  }
  const mid = L => [L.length ? Math.round(median(L.map(z => z.r)) * 1000) / 10 : 0, L.length];
  R = { g: [mid(ratios), ...cfg.groups.map((_, g) => mid(ratios.filter(z => z.g === g)))], p: pts.map((_, i) => mid(ratios.filter(z => z.p === i))) };
  console.log('전세가율(부산 전체)', R.g[0].join('% · 견준 단지·면적 '));
}
const F = KIND === 'wolse' ? [] : [flow(all), ...cfg.groups.map((_, g) => flow(all.filter(x => x.g === g)))];

const bd = new Date(base * 864e5);
const out = {
  base: `${bd.getUTCFullYear()}-${pad(bd.getUTCMonth() + 1)}-${pad(bd.getUTCDate())}`, updated: new Date().toISOString(),
  groups: cfg.groups.map(g => g.name), pts: pts.map(p => p.slice(0, 4)), apts, D, S, F, C, R, K, v: DATA_V, hf: H_FILES,
};
writeFileSync(new URL('data.json', DATA), JSON.stringify(out));
const HDIR = new URL('h/', DATA);
rmSync(HDIR, { recursive: true, force: true }); mkdirSync(HDIR, { recursive: true });
const parts = Array.from({ length: H_FILES }, () => ({}));
for (const [k, v] of Object.entries(H)) parts[+k.split('|')[0] % H_FILES][k] = v;
const mparts = M && Array.from({ length: H_FILES }, () => ({}));
if (M) for (const [k, v] of Object.entries(M)) mparts[+k.split('|')[0] % H_FILES][k] = v;
parts.forEach((p, n) => writeFileSync(new URL(`${n}.json`, HDIR), JSON.stringify({ base: out.base, H: p, M: mparts?.[n] })));
console.log('목록', D.length, '건, 최신 거래일', new Date(latest * 864e5).toISOString().slice(0, 10));

// 상가 실거래가 (config.json 에 "shop": true 일 때만)
if (cfg.shop && !ALL) { const { runShop } = await import('./shop.mjs'); await runShop(cfg, KEY); }
