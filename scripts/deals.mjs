// 재개발·재건축 구역 안 주택·상가·토지 매매 실거래가(국토교통부) → data/deals.json
// 단독·다가구, 상가, 토지는 국토교통부가 번지 일부만 공개해요(예: 1**). 구역 안 번지(assets/zone-lots.json)와 맞을 수 있는 거래만 남겨요.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ROOT } from './config.mjs';
import { finder } from './lot.mjs';

const KEY = process.env.SERVICE_KEY, FILE = new URL('data/deals.json', ROOT), LOTS = readFileSync(new URL('assets/zone-lots.json', ROOT), 'utf8');
const MONTHS = 37, KEEP = 3; // 3년치. 최근 석 달은 신고가 늦게 올라와서 날마다 다시 받아요
const API = { SH: '단독·다가구', RH: '연립·다세대', Nrg: '상업업무용', Land: '토지' };
if (!KEY) { console.log('::warning::SERVICE_KEY 가 없어요'); process.exit(0); }
const now = new Date(Date.now() + 9 * 3600e3), today = now.toISOString().slice(0, 10), v = createHash('sha1').update(LOTS).digest('hex').slice(0, 8);
const ym = Array.from({ length: MONTHS }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7).replace('-', ''));
let old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
if (old.v !== v) old = { v, got: {}, m: {} };
if (process.env.GITHUB_EVENT_NAME === 'push' && old.day === today && Object.keys(API).every(k => old.ok?.includes(k))) { console.log('구역 거래: 오늘 자료가 이미 있어요'); process.exit(0); }
const lots = JSON.parse(LOTS), find = finder(lots), GU = [...new Set(Object.values(lots).flatMap(z => Object.keys(z).map(k => k.slice(0, 5))))];
const tag = (x, t) => (x.match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1]?.trim() || '', num = s => +String(s).replace(/,/g, '') || 0, sleep = ms => new Promise(r => setTimeout(r, ms));
const closed = new Set(); let calls = 0, fails = 0;
async function month(k, gu, m) {
  const out = [];
  for (let page = 1; page < 20; page++) {
    let x = '', ok = false;
    for (let t = 0; t < 3 && !ok; t++) {
      try { calls++; const r = await fetch(`https://apis.data.go.kr/1613000/RTMSDataSvc${k}Trade/getRTMSDataSvc${k}Trade?serviceKey=${encodeURIComponent(KEY)}&LAWD_CD=${gu}&DEAL_YMD=${m}&numOfRows=1000&pageNo=${page}`, { signal: AbortSignal.timeout(20000) }); if (r.status === 403) { closed.add(k); return null; } x = await r.text(); ok = r.ok && /<resultCode>0+<\/resultCode>/.test(x); } catch {}
      if (!ok) await sleep(1200 * (t + 1));
    }
    if (!ok) { fails++; return null; }
    const it = x.split('<item>').slice(1);
    for (const i of it) {
      if (tag(i, 'cdealType') === 'O') continue; // 해제된 거래
      const dong = tag(i, 'umdNm'), j = tag(i, 'jibun'); if (!j || !find(gu, dong, j).length) continue;
      const d = `${tag(i, 'dealYear')}-${tag(i, 'dealMonth').padStart(2, '0')}-${tag(i, 'dealDay').padStart(2, '0')}`;
      // [날짜, 동, 번지, 종류, 땅㎡, 건물㎡, 만원, 지은 해, 층, 이름, 지분 거래]
      out.push([d, dong, j, k === 'SH' ? tag(i, 'houseType') : k === 'RH' ? tag(i, 'houseType') || '연립다세대' : k === 'Nrg' ? tag(i, 'buildingUse') : tag(i, 'jimok'),
        num(tag(i, k === 'Land' ? 'dealArea' : k === 'RH' ? 'landAr' : 'plottageAr')), num(tag(i, { SH: 'totalFloorAr', RH: 'excluUseAr', Nrg: 'buildingAr' }[k] || '-')), num(tag(i, 'dealAmount')), num(tag(i, 'buildYear')), tag(i, 'floor'), tag(i, 'mhouseNm'), /지분/.test(tag(i, 'shareDealingType')) ? 1 : 0]);
    }
    if (it.length < 1000) break;
  }
  return out;
}
const jobs = []; const m = {};
for (const k of Object.keys(API)) for (const gu of GU) ym.forEach((y, n) => { const id = `${k}|${gu}|${y}`; if (old.m[id]) m[id] = old.m[id]; if (n < KEEP || !old.got[id]) jobs.push([k, gu, y, id]); });
const got = { ...old.got }, end = Date.now() + 9 * 60e3;
await Promise.all([1, 2, 3, 4].map(async () => { while (jobs.length && Date.now() < end) { const [k, gu, y, id] = jobs.shift(); if (closed.has(k)) continue; const r = await month(k, gu, y); if (r) { got[id] = 1; if (r.length) m[id] = r; else delete m[id]; } } }));
for (const id of Object.keys(got)) if (!ym.includes(id.slice(-6))) { delete got[id]; delete m[id]; }
const ok = Object.keys(API).filter(k => !closed.has(k) && ym.every(y => GU.every(g => got[`${k}|${g}|${y}`])));
writeFileSync(FILE, JSON.stringify({ v, day: today, ok, got, m }));
const cnt = k => Object.entries(m).filter(([id]) => id.startsWith(k + '|')).reduce((a, [, r]) => a + r.length, 0);
console.log('구역 거래', Object.entries(API).map(([k, n]) => `${n} ${closed.has(k) ? '아직 막힘' : cnt(k) + '건'}`).join(', '), `· 요청 ${calls}, 실패 ${fails}, 남은 달 ${jobs.length}`);
