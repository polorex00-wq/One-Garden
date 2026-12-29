// 재개발·재건축 고시·공고 모으기 → data/gosi.json (제목·날짜·기관·원문 주소만 담고, 원문은 공식 누리집으로 연결해요)
//  · 토지이음(국토교통부): 부산시와 구·군의 고시  · 부산광역시 고시공고  · 16개 구·군청 고시공고(공람공고, 추진위 승인 등)
// 곳마다 처음에는 전부, 그 뒤로는 최근 것만 다시 봐요. 한번 모은 공고는 지우지 않아요. 안 열린 곳은 다음 날 다시 받아요.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const FILE = new URL('../data/gosi.json', import.meta.url);
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { items: [] };
const done = old.done || {}; // 전부 받아 본 곳 → 마지막으로 받은 날
const FULL = k => process.env.FULL === '1' || !done[k];
const kst = (ago = 0) => new Date(Date.now() + 9 * 3600e3 - ago * 864e5).toISOString().slice(0, 10);
const today = kst();
if (process.env.GITHUB_EVENT_NAME === 'push' && old.day === today) { console.log('오늘 이미 받았어요'); process.exit(0); }
const GU = { 26110: '중구', 26140: '서구', 26170: '동구', 26200: '영도구', 26230: '부산진구', 26260: '동래구', 26290: '남구', 26320: '북구', 26350: '해운대구', 26380: '사하구', 26410: '금정구', 26440: '강서구', 26470: '연제구', 26500: '수영구', 26530: '사상구', 26710: '기장군' };
const HOST = { 중구: 'bsjunggu', 서구: 'bsseogu', 동구: 'bsdonggu', 영도구: 'yeongdo', 부산진구: 'busanjin', 동래구: 'dongnae', 남구: 'bsnamgu', 북구: 'bsbukgu', 해운대구: 'haeundae', 사하구: 'saha', 금정구: 'geumjeong', 강서구: 'bsgangseo', 연제구: 'yeonje', 수영구: 'suyeong', 사상구: 'sasang', 기장군: 'gijang' };
const WORDS = ['재개발', '재건축', '가로주택', '정비구역', '재정비촉진', '주거환경', '정비사업'];
const REL = /재개발|재건축|정비구역|정비예정구역|가로주택|주거환경개선|주거환경정비|재정비촉진|소규모주택|노후계획도시|분양받을 권리|권리산정/;
const SKIP = /입찰|용역|공시송달|채용|합격|견적|요트경기장|셔틀|북항|항만|감리|기간제|재결|발굴|매장유산|CCTV|행정예고|하수도|안전점검|개찰/;
const wait = ms => new Promise(r => setTimeout(r, ms));
let calls = 0, fails = 0;
const T0 = Date.now(), LIMIT = +(process.env.LIMIT_MIN || 10) * 60e3; // 10분이 넘으면 거기까지만 저장하고, 못 끝낸 곳은 다음 날 이어서 받아요
const text = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('euc-kr').decode(b); } };
async function get(url, body, tries = 3) {
  if (Date.now() - T0 > LIMIT) return null;
  for (let i = 1; ; i++) {
    try {
      calls++;
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) });
      if (!r.ok) throw new Error('응답 ' + r.status);
      const t = text(Buffer.from(await r.arrayBuffer()));
      await wait(250);
      return t;
    } catch (e) { if (i >= tries) { fails++; console.log('못 받음', url.slice(8, 50), e.cause?.code || e.message); return null; } await wait(1500 * i); }
  }
}
const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const tx = s => ent(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const trs = h => [...h.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(m => [m[0], [...m[0].matchAll(/<td[\s\S]*?<\/td>/gi)].map(c => tx(c[0]))]).filter(r => r[1].length >= 3);

const all = new Map(old.items.map(x => [x.k, x]));
let fresh = 0;
const put = x => { const o = all.get(x.k); if (!o) { all.set(x.k, x); fresh++; } else Object.assign(o, x, { g: o.g && x.g ? [...new Set([...o.g, ...x.g])] : o.g || x.g, o: o.o && o.o.length > x.o.length ? o.o : x.o }); };

async function eum(code, word) {
  let seen = '';
  for (let p = 1; p <= 30; p++) {
    const h = await get('https://www.eum.go.kr/web/gs/gv/gvGosiList.jsp', { pageNo: String(p), select2: '2600000000', select3: code + '00000', selSggCd: code + '00000', zonenm: word, listSize: '50', ...(FULL('eum') ? {} : { startdt: kst(90), enddt: today }) });
    if (!h) return false;
    const rs = trs(h).map(([r, c]) => ({ seq: (r.match(/seq=(\d+)/) || [])[1], c })).filter(x => x.seq);
    const sig = rs.map(x => x.seq).join();
    if (!rs.length || sig === seen) return; seen = sig;
    for (const { seq, c } of rs) {
      if (!c[1].startsWith('부산')) continue;
      const t = c[2].replace(/^\[[^\]]*\]\s*/, '');
      if (!REL.test(t)) continue;
      const m = c[1].match(/(\d{4})\s*-\s*(\d+)/), who = c[1].replace(/\s*(고시|공고).*$/, '');
      put({ k: m ? `${who}|고시|${m[1]}-${+m[2]}` : 'e' + seq, d: c[0], y: '고시', n: c[1], t, o: c[3] || who, g: [GU[code]], e: +seq });
    }
    if (rs.length < 50) return;
  }
}
async function busan(word) {
  for (let p = 1; p <= 80; p++) {
    const h = await get(`https://www.busan.go.kr/nbgosi/list?conIfmStdt=${FULL('busan') ? '2010-01-01' : kst(90)}&conIfmEnddt=${today}&conGosiGbn=&schKeyType=A&srchText=${encodeURIComponent(word)}&curPage=${p}`);
    if (!h) return false;
    const rs = trs(h).map(([r, c]) => ({ s: (r.match(/sno=(\d+)/) || [])[1], b: (r.match(/gosiGbn=(\w)/) || [])[1], c })).filter(x => x.s);
    for (const { s, b, c } of rs) {
      const m = c[0].match(/(\d{4})-(\d+)/), y = { N: '고시', A: '공고', P: '입법예고' }[b] || '공고';
      if (!REL.test(c[1]) || SKIP.test(c[1]) || y === '입법예고') continue;
      put({ k: m ? `부산광역시|${y}|${m[1]}-${+m[2]}` : 'b' + s, d: c[3].replace(/\./g, '-'), y, n: `부산광역시 ${y} 제${c[0]}호`, t: c[1], o: '부산광역시 ' + c[2], b: +s, bg: b });
    }
    if (rs.length < 10) return;
  }
}
// 구·군청 고시공고 (새올 전자민원). 원문은 '관리번호'로 열어요
async function guBoard(gu, word) {
  const U = `https://eminwon.${HOST[gu]}.go.kr/emwp/gov/mogaha/ntis/web/ofr/action/OfrAction.do`;
  let seen = '';
  for (let p = 1; p <= (FULL(gu) ? 12 : 1); p++) {
    const h = await get(U, { pageIndex: String(p), jndinm: 'OfrNotAncmtEJB', context: 'NTIS', method: 'selectListOfrNotAncmt', methodnm: 'selectListOfrNotAncmtHomepage', not_ancmt_mgt_no: '', homepage_pbs_yn: 'Y', subCheck: 'Y', ofr_pageSize: '100', not_ancmt_se_code: '01,02,03,04,05', title: '고시공고', cha_dep_code_nm: '', initValue: 'Y', countYn: 'Y', list_gubun: 'A', not_ancmt_sj: word, Key: 'B_Subject', temp: word });
    if (!h) return false;
    const rs = trs(h).map(([r, c]) => ({ id: (r.match(/searchDetail\(\s*'?(\w+)/) || [])[1], c })).filter(x => x.id);
    const sig = rs.map(x => x.id).join();
    if (!rs.length || sig === seen) return true; seen = sig;
    for (const { id, c } of rs) {
      const d = c.find(v => /^20\d\d-\d\d-\d\d$|^19\d\d-\d\d-\d\d$/.test(v)), no = c.find(v => /제?\s?\d{4}-\d+\s?호?$/.test(v) && v.length < 40 && v !== d);
      const i = c.indexOf(d), t = [...c].filter(v => v !== no).sort((a, b) => b.length - a.length)[0];
      if (!d || !t || !REL.test(t)) continue;
      const m = no && no.match(/(\d{4})-(\d+)/), y = /고시/.test(no || '') ? '고시' : /공고/.test(no || '') ? '공고' : /공고|공람|열람|공개|안내/.test(t) ? '공고' : '고시';
      const who = '부산광역시 ' + gu;
      put({ k: m ? `${who}|${y}|${m[1]}-${+m[2]}` : `${HOST[gu]}${id}`, d, y, n: m ? `${who} ${y} 제${m[1]}-${+m[2]}호` : '', t: t.replace(/\s*\.\.\.$/, '…').replace(/\s건의$/, ''), o: `${who} ${i > 0 && c[i - 1] !== t ? c[i - 1] : ''}`.trim(), g: [gu], m: id, h: HOST[gu] });
    }
    if (rs.length < 100) return true;
  }
  return true;
}
const ok = {};
const every = async (key, list) => { let good = true; const t = Date.now(); for (const f of list) { if (await f() === false) { good = false; if (key in HOST) break; } } if (good) ok[key] = today; console.log(key, good ? '끝' : '못 끝냄', Math.round((Date.now() - t) / 1000) + '초'); return good; };
const codes = Object.keys(GU);
await Promise.all([
  every('busan', WORDS.map(w => () => busan(w))),
  Promise.all([0, 1, 2].map(n => every('eum' + n, codes.filter((_, i) => i % 3 === n).flatMap(c => WORDS.map(w => () => eum(c, w)))))).then(a => { if (a.every(Boolean)) ok.eum = today; }),
  ...Object.keys(HOST).map(gu => every(gu, WORDS.map(w => () => guBoard(gu, w)))),
]);
for (const n of [0, 1, 2]) delete ok['eum' + n];
// 번호 없이 올라온 구청 공고가 토지이음에도 있으면 하나로 합쳐요
const flat = s => s.replace(/[^가-힣0-9A-Za-z]/g, '');
const byT = new Map();
for (const x of all.values()) if (x.e) byT.set((x.g || [])[0] + flat(x.t), x);
for (const [k, x] of all) {
  if (!x.m || x.n) continue;
  const y = byT.get(x.g[0] + flat(x.t));
  if (y && y !== x && Math.abs(Date.parse(y.d) - Date.parse(x.d)) < 21 * 864e5) { y.m = x.m; y.h = x.h; if (!y.o.includes(x.o)) y.o = x.o; all.delete(k); }
}
const items = [...all.values()].filter(x => REL.test(x.t) && !SKIP.test(x.t)).sort((a, b) => b.d.localeCompare(a.d) || a.k.localeCompare(b.k));
console.log(`고시·공고 ${items.length}건 (새로 ${fresh}건), 요청 ${calls}번, 실패 ${fails}번`);
console.log('받은 곳:', Object.keys(ok).join(' '), '/ 못 받은 곳:', ['busan', 'eum', ...Object.keys(HOST)].filter(k => !ok[k]).join(' ') || '없음');
if (!Object.keys(ok).length || items.length < old.items.length * .8) { console.log('이번에는 저장하지 않아요'); process.exit(1); }
writeFileSync(FILE, JSON.stringify({ day: today, done: { ...done, ...ok }, items }).replace(/\{"k"/g, '\n{"k"') + '\n');
