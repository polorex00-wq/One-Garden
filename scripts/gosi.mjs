// 재개발·재건축 고시·공고 모으기 → data/gosi.json (제목·날짜·기관·원문 주소만 담고, 원문은 공식 누리집으로 연결해요)
//  · 토지이음(국토교통부): 부산시와 16개 구·군의 고시   · 부산광역시 누리집 고시공고: 부산시 고시와 공고
// 처음에는 전부, 그 뒤로는 최근 90일만 다시 봐요. 한번 모은 공고는 지우지 않아요.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const FILE = new URL('../data/gosi.json', import.meta.url);
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { items: [] };
const FULL = process.env.FULL === '1' || !old.full;
const kst = (ago = 0) => new Date(Date.now() + 9 * 3600e3 - ago * 864e5).toISOString().slice(0, 10);
const today = kst();
if (process.env.GITHUB_EVENT_NAME === 'push' && old.day === today && !FULL) { console.log('오늘 이미 받았어요'); process.exit(0); }
const GU = { 26110: '중구', 26140: '서구', 26170: '동구', 26200: '영도구', 26230: '부산진구', 26260: '동래구', 26290: '남구', 26320: '북구', 26350: '해운대구', 26380: '사하구', 26410: '금정구', 26440: '강서구', 26470: '연제구', 26500: '수영구', 26530: '사상구', 26710: '기장군' };
const WORDS = ['재개발', '재건축', '정비사업', '정비구역', '정비계획', '가로주택', '주거환경', '재정비촉진'];
const REL = /재개발|재건축|정비사업|정비구역|정비계획|정비예정구역|가로주택|주거환경개선|주거환경정비|재정비촉진|소규모주택/;
const SKIP = /입찰|용역|공시송달|채용|합격|견적|요트경기장|셔틀|북항|항만|감리|기간제/;
const wait = ms => new Promise(r => setTimeout(r, ms));
let calls = 0, fails = 0;
async function get(url, body) {
  for (let i = 0; i < 4; i++) {
    try {
      calls++;
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}) });
      if (!r.ok) throw new Error('응답 ' + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      const euc = /euc-kr/i.test((r.headers.get('content-type') || '') + b.toString('latin1', 0, 3000));
      await wait(250);
      return new TextDecoder(euc ? 'euc-kr' : 'utf-8').decode(b);
    } catch (e) { if (i === 3) { fails++; console.log('못 받음', url.slice(0, 60), e.cause?.code || e.message); return null; } await wait(1500 * (i + 1)); }
  }
}
const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const tx = s => ent(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const trs = h => [...h.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map(m => [m[0], [...m[0].matchAll(/<td[\s\S]*?<\/td>/gi)].map(c => tx(c[0]))]).filter(r => r[1].length >= 4);

const all = new Map(old.items.map(x => [x.k, x]));
let fresh = 0;
const put = x => { const o = all.get(x.k); if (!o) { all.set(x.k, x); fresh++; } else Object.assign(o, x, { g: o.g && x.g ? [...new Set([...o.g, ...x.g])] : o.g || x.g, o: o.o && o.o.length > x.o.length ? o.o : x.o }); };

async function eum(code, word) {
  let seen = '';
  for (let p = 1; p <= 30; p++) {
    const h = await get('https://www.eum.go.kr/web/gs/gv/gvGosiList.jsp', { pageNo: String(p), select2: '2600000000', select3: code + '00000', selSggCd: code + '00000', zonenm: word, listSize: '50', ...(FULL ? {} : { startdt: kst(90), enddt: today }) });
    if (!h) return;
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
    const h = await get(`https://www.busan.go.kr/nbgosi/list?conIfmStdt=${FULL ? '2010-01-01' : kst(90)}&conIfmEnddt=${today}&conGosiGbn=&schKeyType=A&srchText=${encodeURIComponent(word)}&curPage=${p}`);
    if (!h) return;
    const rs = trs(h).map(([r, c]) => ({ s: (r.match(/sno=(\d+)/) || [])[1], b: (r.match(/gosiGbn=(\w)/) || [])[1], c })).filter(x => x.s);
    for (const { s, b, c } of rs) {
      const m = c[0].match(/(\d{4})-(\d+)/), y = { N: '고시', A: '공고', P: '입법예고' }[b] || '공고';
      if (!REL.test(c[1]) || SKIP.test(c[1]) || y === '입법예고') continue;
      put({ k: m ? `부산광역시|${y}|${m[1]}-${+m[2]}` : 'b' + s, d: c[3].replace(/\./g, '-'), y, n: `부산광역시 ${y} 제${c[0]}호`, t: c[1], o: '부산광역시 ' + c[2], b: +s, bg: b });
    }
    if (rs.length < 10) return;
  }
}
await Promise.all([
  (async () => { for (const w of WORDS) await busan(w); })(),
  ...[0, 1, 2].map(async n => { for (const [i, c] of Object.keys(GU).entries()) if (i % 3 === n) for (const w of WORDS) await eum(c, w); }),
]);
const items = [...all.values()].filter(x => !SKIP.test(x.t)).sort((a, b) => b.d.localeCompare(a.d) || a.k.localeCompare(b.k));
console.log(`고시·공고 ${items.length}건 (새로 ${fresh}건), 요청 ${calls}번, 실패 ${fails}번`);
if (fails > 5 || !items.length) { console.log('실패가 많아 이번에는 저장하지 않아요'); process.exit(1); }
writeFileSync(FILE, JSON.stringify({ day: today, full: old.full || (FULL && !fails ? today : ''), items }).replace(/\{"k"/g, '\n{"k"') + '\n');
