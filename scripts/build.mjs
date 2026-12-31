// 페이지 묶기: config.json 내용을 페이지에 넣고, 카톡 미리보기 그림을 만들어 _site/ 에 모아요.
// GitHub Actions가 이 _site 폴더를 GitHub Pages로 올려요.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, cpSync, readdirSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadConfig, BUSAN, short, baseDong, ROOT } from './config.mjs';
import { zoneOf, stepOf } from './zone.mjs';
import { stepDates, STEPS } from './steps.mjs';

const cfg = loadConfig();
// 워크플로가 '올릴지 말지' 알 수 있게 알려 줘요
if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `ready=${cfg.ready}\n`, { flag: 'a' });
const OUT = new URL('_site/', ROOT);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const copy = (from, to = from) => { if (existsSync(new URL(from, ROOT))) cpSync(new URL(from, ROOT), new URL(to, OUT), { recursive: true }); };
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
copy('assets');
copy('setup.html');
writeFileSync(new URL('.nojekyll', OUT), '');

// 아직 설정 전이면 설정 도우미만 올려요
if (!cfg.ready) {
  copy('setup.html', 'index.html');
  console.log('config.json 이 비어 있어서 설정 도우미 페이지만 올립니다.');
  process.exit(0);
}

// 주소: config.siteUrl → GitHub 저장소 이름으로 계산
const [owner = '', repo = ''] = (process.env.GITHUB_REPOSITORY || '').split('/');
let site = cfg.siteUrl || (owner ? (repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? `https://${owner.toLowerCase()}.github.io/` : `https://${owner.toLowerCase()}.github.io/${repo}/`) : '');
if (site && !site.endsWith('/')) site += '/';

// 페이지에 넣을 설정 (화면에 필요한 것만)
const O = cfg.office;
const client = { office: O, color: cfg.color, area: cfg.area, groups: cfg.groups.map(g => g.name), title: cfg.title, site, shop: cfg.shop };
// 부산 전체 자료(.busan-full)가 있으면 첫 페이지에도 다른 구로 넘어가는 버튼을 달아요
const hasFull = existsSync(new URL('.busan-full/data.json', ROOT));
if (hasFull) client.gu = BUSAN.regions.map(r => [r.code, short(r.name)]);
const inject = (html, c = client) => html.replace('/*CFG*/null', () => JSON.stringify(c).replace(/</g, '\\u003c'));
const names = cfg.groups.map(g => g.name).join('·');
const PAGES = {
  'index.html': { title: cfg.title, desc: cfg.description || `${O.name}에서 알려 드리는 ${names} 아파트 실거래가와 신고가. 지도에서 바로 확인하세요. 매일 새벽 갱신.`, og: 'og.png' },
  'news.html': { title: `${cfg.area} 부동산 뉴스`, desc: `${O.name}에서 매일 새벽 모아 드리는 ${names} 재건축·분양·시세 소식.`, og: 'og-news.png' },
  'card.html': { title: `${O.name}${O.ceo ? ` · ${O.ceo} 대표` : ''}`, desc: `오늘의 ${cfg.area} 신고가와 부동산 뉴스가 매일 새로 담기는 명함이에요. 눌러서 뒤집어 보세요.`, og: 'og-card.png' },
};
if (existsSync(new URL('data/gosi.json', ROOT))) PAGES['gosi.html'] = { title: '부산 재개발·재건축 고시공고', desc: `${O.name}에서 부산시와 구청의 재개발·재건축 고시와 공고를 구역별로 모아 드려요. 매주 수요일 새 공고.`, og: 'og-news.png', src: 'gosi-all.html' };
if (PAGES['gosi.html']) PAGES['gosi-all.html'] = { ...PAGES['gosi.html'], title: '부산 재개발·재건축 전체 고시공고' };
if (existsSync(new URL('data/zones.json', ROOT)) && existsSync(new URL('assets/zone-shapes.json', ROOT))) PAGES['zone-map.html'] = { title: '부산 재개발·재건축 지도', desc: `${O.name}에서 부산 재개발·재건축 구역의 위치와 진행 단계를 지도로 보여 드려요.`, og: 'og-news.png' };
// 고시공고 주소(블로그 단추가 여는 곳)는 지도 모양이에요: 구역을 누르면 그 구역 공고가 나와요. 날짜순 전체 목록은 gosi-all.html
if (PAGES['gosi.html'] && PAGES['zone-map.html']) Object.assign(PAGES['gosi.html'], { src: 'zone-map.html', desc: `${O.name}에서 부산 재개발·재건축 구역의 위치와 진행 단계, 구역별 고시·공고를 지도로 보여 드려요.` });
if (cfg.shop) PAGES['shop.html'] = { title: `${cfg.area} 상가 실거래가`, desc: `${O.name}에서 알려 드리는 ${names} 상가·사무실·건물 매매 실거래가. 매일 새벽 갱신.`, og: 'og.png' };
for (const [file, p] of Object.entries(PAGES)) {
  const url = site + (file === 'index.html' ? '' : file);
  const meta = [
    `<meta name="description" content="${attr(p.desc)}">`,
    `<meta property="og:type" content="website">`,
    site && `<meta property="og:url" content="${attr(url)}">`,
    `<meta property="og:site_name" content="${attr(O.name)}">`,
    `<meta property="og:title" content="${attr(p.title)}">`,
    `<meta property="og:description" content="${attr(p.desc)}">`,
    `<meta property="og:image" content="${attr(site + p.og)}">`,
    `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].filter(Boolean).join('\n');
  let html = inject(read(p.src || file)).replace('<!--META-->', meta).replace(/<title>[^<]*<\/title>/, `<title>${attr(p.title)}</title>`);
  writeFileSync(new URL(file, OUT), html);
}

// 같은 공고가 두 누리집에 번호 없이 또 올라온 것(같은 무렵, 같은 제목. 구청 목록은 긴 제목을 …로 줄여요)은 한 건으로 합쳐요
function notices() {
  const d = JSON.parse(read('data/gosi.json')), flat = s => s.replace(/&#8231;/g, '').replace(/[^가-힣0-9A-Za-z]/g, ''), kept = [], by = {};
  const same = (a, b) => { const s = flat(a.t), t = flat(b.t); return (s === t || (a.t.endsWith('…') && s.length > 15 && t.startsWith(s))) && Math.abs(Date.parse(a.d) - Date.parse(b.d)) <= 14 * 864e5 && (!a.g?.length || !b.g?.length || a.g.some(g => b.g.includes(g))); };
  for (const x of d.items) if (x.n) { kept.push(x); (by[flat(x.t).slice(0, 12)] ||= []).push(x); }
  for (const x of d.items) if (!x.n) {
    const y = (by[flat(x.t).slice(0, 12)] || []).find(y => !y.m && same(x, y));
    if (y) { y.m = x.m; y.h = x.h; if (!y.g?.length) y.g = x.g; } else { if (/위한 주민|공람/.test(x.t)) x.y = '공고'; kept.push(x); }
  }
  console.log('겹친 공고 합침', d.items.length - kept.length);
  return { ...d, items: kept.sort((a, b) => b.d.localeCompare(a.d)) };
}
// 재개발·재건축 고시공고: 구역 이름(z)과 진행 단계(s)를 붙여요. 구를 모르는 부산시 공고는 같은 구역·같은 동네 공고를 보고 채워요
if (PAGES['gosi.html']) {
  const d = notices(), near = {}, base = z => z.replace(/동?[\dA-Z-]+$/, '');
  const GU = BUSAN.regions.map(r => short(r.name));
  for (const x of d.items) { x.t = x.t.replace(/&#8231;/g, '·'); x.z = zoneOf(x.t); x.s = stepOf(x.t); x.g = x.g || []; if (x.z && x.g.length === 1) for (const k of [x.z, base(x.z)]) { near[k] ||= {}; near[k][x.g[0]] = (near[k][x.g[0]] || 0) + 1; } }
  near['복산'] = { 동래구: 1 };
  const best = k => near[k] && Object.entries(near[k]).sort((a, b) => b[1] - a[1])[0][0];
  for (const x of d.items) {
    if (!x.g.length) { const g = best(x.z) || best(base(x.z)) || GU.find(g => g.length > 2 && x.t.includes(g)); if (g) x.g = [g]; }
    if (x.z && x.g.length) { const g = best(x.z); if (g) x.g = [g]; }
    delete x.k;
  }
  console.log('고시공고', d.items.length, '건, 구역 있음', d.items.filter(x => x.z).length, ', 구 모름', d.items.filter(x => !x.g.length).length);
  writeFileSync(new URL('gosi.json', OUT), JSON.stringify({ day: d.day, miss: d.done ? GU.filter(g => !d.done[g]) : [], items: d.items }));
}
// 재개발·재건축 지도: 부산시 자료(단계)에 테두리(assets/zone-shapes.json: 고시 도면 + 국토교통부 브이월드)와 고시공고 건수를 붙여요
if (PAGES['zone-map.html']) {
  const d = JSON.parse(read('data/zones.json')), sh = JSON.parse(read('assets/zone-shapes.json')), cnt = {}, byName = {};
  if (existsSync(new URL('gosi.json', OUT))) for (const x of JSON.parse(readFileSync(new URL('gosi.json', OUT), 'utf8')).items) if (x.z) for (const g of x.g) { cnt[`${g} ${x.z}`] = (cnt[`${g} ${x.z}`] || 0) + 1; (byName[x.z] ||= {})[g] = (byName[x.z][g] || 0) + 1; }
  // 구 이름: 주소 → 테두리 → 고시공고 → 이름에 든 동
  const GN = { 26110: '중구', 26140: '서구', 26170: '동구', 26200: '영도구', 26230: '부산진구', 26260: '동래구', 26290: '남구', 26320: '북구', 26350: '해운대구', 26380: '사하구', 26410: '금정구', 26440: '강서구', 26470: '연제구', 26500: '수영구', 26530: '사상구', 26710: '기장군' };
  const dong = Object.keys(JSON.parse(read('data/busan-coords.json'))).map(k => [k.split('|')[1], GN[k.slice(0, 5)]]).filter(([n]) => /동$/.test(n));
  const DN = /^(낙민|신낙민|동래역|동서산장|명륜|명보|명서|명안|명장|복산|사직|수안|안락|온천|여고북로)/;
  const KNOWN = [[/^시민공원/, '부산진구'], [/^서금사/, '금정구'], [/^영도/, '영도구'], [/^(센텀|대우마리나|경남마리나)/, '해운대구'], [/^좌천범일/, '동구'], [/^남산역/, '금정구'], [DN, '동래구']];
  const one = a => { const u = [...new Set(a)]; return u.length === 1 ? u[0] : ''; };
  const guOf = (x, s) => (x.l.match(/\S+[구군](?=\s)/g) || []).find(g => Object.values(GN).includes(g)) || s?.gu || KNOWN.find(([r]) => r.test(x.n))?.[1]
    || one(dong.filter(([n]) => x.l.includes(n)).map(v => v[1])) || Object.entries(byName[x.n] || {}).sort((a, b) => b[1] - a[1])[0]?.[0]
    || one(dong.filter(([n]) => n.length > 2 && x.n.startsWith(n.slice(0, -1))).map(v => v[1])) || '';
  const items = d.items.filter(x => !/^해제/.test(x.s)).map(x => { const s = sh[`${x.n} ${x.k}`], gu = guOf(x, s), g = /재개발|재건축/.test(x.k) && !/소규모/.test(x.k) && cnt[`${gu} ${x.n}`] ? x.n : ''; return { ...x, gu, ...(s ? { p: s.p, o: s.o, more: s.more, src: s.src, at: s.at } : {}), ...(g ? { g, gn: cnt[`${gu} ${g}`] } : {}) }; })
    .sort((a, b) => !a.p - !b.p || a.n.localeCompare(b.n, 'ko', { numeric: true }));
  // 단계별 날짜: 시 자료가 먼저, 없으면 고시가 나온 날. 줄: [단계, 날짜], ds=1 이면 시 자료
  const NEWS = {}, SD = existsSync(new URL('assets/zone-steps.json', ROOT)) ? JSON.parse(read('assets/zone-steps.json')) : {};
  if (existsSync(new URL('gosi.json', OUT))) for (const x of JSON.parse(readFileSync(new URL('gosi.json', OUT), 'utf8')).items) if (x.z) for (const g of x.g) (NEWS[`${g} ${x.z}`] ||= []).push(x);
  for (const x of items) { const c = SD[`${x.n} ${x.k}`], both = items.some(y => y !== x && y.gu === x.gu && y.n === x.n), t = c?.length ? c : x.g ? stepDates(x, NEWS[`${x.gu} ${x.g}`] || [], both) : []; if (t.length) { x.dt = t; if (c?.length) x.ds = 1; } }
  console.log('단계 날짜', items.filter(x => x.dt).length, '곳', STEPS.map((n, i) => `${n} ${items.filter(x => x.dt?.some(v => v[0] === i)).length}`).join(', '));
  console.log('구역 지도', items.length, '곳, 테두리', items.filter(x => x.p).length, '· 구 모름', items.filter(x => !x.gu).map(x => x.n).join(', '));
  writeFileSync(new URL('zones.json', OUT), JSON.stringify({ day: d.day, items }));
}
// 그림·자료 복사
for (const f of readdirSync(ROOT)) if (/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(f)) copy(f);
// 진짜 공급면적(건축물대장, data/supply.json)을 거래마다 붙여요. 없는 곳은 0 이고 페이지에서 전용 평당가를 써요
const SUP = existsSync(new URL('data/supply.json', ROOT)) ? JSON.parse(read('data/supply.json')).c : {};
const supOf = (codes, dong, apt, area) => { for (const c of codes) { const v = SUP[`${c}|${baseDong(dong)}|${apt}`]?.a[Number(area).toFixed(2)]; if (v) return v; } return 0; };
function withSupply(from, to, codesOf) {
  if (!existsSync(new URL(from, ROOT))) return;
  const d = JSON.parse(read(from)); d.U = d.D.map(r => supOf(codesOf(d.pts[r[0]][1]), d.pts[r[0]][0], d.apts[r[1]], r[2]));
  console.log(from, '공급면적 있는 거래', d.U.filter(Boolean).length, '/', d.U.length);
  writeFileSync(new URL(to, OUT), JSON.stringify(d));
}
withSupply('data/data.json', 'data.json', () => cfg.regions.map(r => r.code));
copy('data/news.json', 'news.json');
if (cfg.shop) copy('data/shop.json', 'shop.json');
copy('data/h', 'h');
copy('config.json');
copy('zone-collect.html'); // 구역 테두리 받는 도구(검색 안 됨, 어디에도 연결 안 함)

// 카톡 미리보기 그림: 직접 올린 og*.png 가 있으면 그것을 쓰고, 없으면 크롬으로 만들어요
const chrome = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].find(b => { try { execFileSync('which', [b], { stdio: 'ignore' }); return true; } catch { return false; } });
for (const [type, file] of [['market', 'og.png'], ['news', 'og-news.png'], ['card', 'og-card.png']]) {
  if (existsSync(new URL(file, ROOT))) { console.log(`${file}: 직접 올린 그림을 써요`); continue; }
  if (!chrome) { console.log(`::warning::크롬이 없어서 ${file} 을 만들지 못했어요`); continue; }
  const tmp = new URL(`.og-${type}.html`, ROOT);
  writeFileSync(tmp, inject(read('scripts/og.html')).replace(`/*TYPE*/'market'`, JSON.stringify(type)));
  try {
    execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=1200,630', '--virtual-time-budget=15000', '--run-all-compositor-stages-before-draw',
      `--screenshot=${fileURLToPath(new URL(file, OUT))}`, tmp.href], { stdio: 'ignore', timeout: 90000 });
    console.log(`${file} 만들었어요`);
  } catch (e) { console.log(`::warning::${file} 을 만들지 못했어요 (${e.message})`); }
  unlinkSync(tmp);
}
// 네이버 블로그 옆 칸 그림. 만들지 못하면 지금 올라가 있는 그림을 그대로 써요
const md = iso => `${+iso.slice(5, 7)}.${+iso.slice(8, 10)}`;
async function blogBox(file, make, height = 616, tpl = 'scripts/blogbox.html') {
  const png = new URL(file, OUT), tmp = new URL(`.box-${file}.html`, ROOT);
  try {
    const d = make();
    if (d.rows && !d.rows.length) throw new Error('거래 자료가 없어요');
    if (!chrome) throw new Error('크롬이 없어요');
    writeFileSync(tmp, read(tpl).replace('/*DATA*/null', () => JSON.stringify(d).replace(/</g, '\\u003c')));
    execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=340,${height}`, '--virtual-time-budget=15000', '--run-all-compositor-stages-before-draw',
      `--screenshot=${fileURLToPath(png)}`, tmp.href], { stdio: 'ignore', timeout: 90000 });
    if (!existsSync(png)) throw new Error('그림이 저장되지 않았어요');
    console.log(`${file} 만들었어요`, JSON.stringify(d.rows || d.text));
  } catch (e) {
    console.log(`::warning::${file} 을 만들지 못했어요 (${e.message})`);
    try { const r = await fetch(site + file); if (r.ok) writeFileSync(png, Buffer.from(await r.arrayBuffer())); } catch {}
  }
  if (existsSync(tmp)) unlinkSync(tmp);
}
// 블로그 칸 색: 벽돌 주황 (아파트 이름은 검정, 금액은 주황)
const BOX = { bg: '#C4532A', top: '#FFE6D2', tit: '#fff', price: '#B5441C', go: '#C4532A', gotx: '#fff', line: '#C4532A' };
// 왼쪽 온천·사직 칸은 부산 전지역 칸과 한눈에 구분되게 블로그 초록
const GREEN = { ...BOX, bg: '#1A7A40', price: '#14693A', go: '#1A7A40', line: '#1A7A40' };
// 블로그 칸 그림(blog11-*.png)을 만들고, 같은 순위를 핸드폰용 페이지(top.html)에도 써요
const TOPS = {};
async function rankBox(name, make, extra = 0) {
  await blogBox(`blog11-${name}.png`, make, 1076 + extra);
  try { const d = make(); if (d.rows.length) TOPS[name] = d; } catch {}
}
// 배너 바로 밑 양쪽 버튼: 부동산 세금(왼쪽 맨 위), 재개발 소식(오른쪽 맨 위, 새 공고 수는 매일 바뀌어요)
await blogBox('top-tax.png', () => ({ img: 'assets/top-tax.png', text: '살 때 · 팔 때 미리 보기 ›' }), 272, 'scripts/topbox.html');
if (PAGES['gosi.html']) await blogBox('top-news.png', () => {
  const d = notices(), from = new Date(Date.parse(d.day) - 30 * 864e5).toISOString().slice(0, 10);
  const n = d.items.filter(x => x.d >= from).length;
  return { img: 'assets/top-news.png', text: n ? `최근 한 달 새 공고 ${n}건 ›` : '구역별 고시·공고 보기 ›' };
}, 272, 'scripts/topbox.html');
// 왼쪽: config.json 에 적은 동네에서 최근 한 달 동안 금액이 높은 순서로 10건 (단지마다 가장 비싼 것 하나, 해제된 거래는 빼요)
// 1평(3.3058㎡)당 가격: 공급면적을 알면 공급, 모르면 전용 기준
const perPy = (price, area, sup = 0) => area > 0 ? `${sup ? '공급' : '전용'} 평당 ${Math.round(price / ((sup || area) / 3.3058)).toLocaleString('ko-KR')}만` : '';
const eok = p => p >= 1e4 ? `${+(p / 1e4).toFixed(2)}억` : `${p.toLocaleString('ko-KR')}만`;
await rankBox('left', () => {
  const d = JSON.parse(read('data/data.json')), day0 = Date.parse(`${d.base}T00:00:00Z`) / 864e5, seen = new Set();
  const end = Math.floor((Date.parse(d.updated) + 9 * 3600e3) / 864e5), from = end - 29, iso = n => new Date(n * 864e5).toISOString();
  const rows = d.D.filter(r => !(r[7] & 2) && day0 + r[5] >= from).sort((a, b) => b[4] - a[4] || b[5] - a[5])
    .filter(r => { const k = `${r[0]}|${r[1]}`; return !seen.has(k) && seen.add(k); }).slice(0, 10);
  return { reg: names, title: '아파트 실거래가 TOP 10', rank: true, color: GREEN, rows: rows.map(r => ({ name: d.apts[r[1]], place: [cfg.regions.length === 1 ? short(cfg.regions[0].name) : '', d.pts[r[0]][0]].filter(Boolean).join(' '), sub: `${md(iso(day0 + r[5]))} · 전용 ${Math.round(r[2])}㎡`, price: eok(r[4]), per: perPy(r[4], r[2], supOf(cfg.regions.map(x => x.code), d.pts[r[0]][0], d.apts[r[1]], r[2])) })), foot: `최근 한 달 · ${md(iso(end))}까지 신고분 · 국토부` };
});
// 오른쪽: 부산 전체 (scripts/busan.py 가 .busan/ 에 받아 둔 자료)
// 아직 자료가 없는 종류(활용신청 전)는 페이지와 메뉴에서 빼요
const KIND_PAGE = { trade: 'index.html', rent: 'rent.html', silv: 'silv.html' };
const has = k => existsSync(new URL(`.busan/${k}.json`, ROOT));
if (has('trade')) {
  copy('busan');
  copy('.busan', 'busan/data');
  for (const [k, page] of Object.entries(KIND_PAGE)) if (!has(k)) {
    rmSync(new URL(`busan/${page}`, OUT));
    for (const other of Object.values(KIND_PAGE)) {
      const f = new URL(`busan/${other}`, OUT);
      if (existsSync(f)) writeFileSync(f, readFileSync(f, 'utf8').replace(new RegExp(`<a href="${page}"[^>]*>[^<]*</a>`), ''));
    }
  }
}
// 부산 전체 실거래가 페이지: 첫 페이지와 같은 모양에 구 버튼 16개 (자료가 있으면 예전 순위 목록 페이지를 대신해요)
if (hasFull) {
  const up = f => f && `../${f}`;
  const base = { ...client, area: BUSAN.area, groups: BUSAN.regions.map(r => short(r.name)), codes: BUSAN.regions.map(r => r.code),
    office: { ...O, logo: up(O.logo), photo: up(O.photo) }, shop: false, gu: null, data: 'full/' };
  mkdirSync(new URL('busan/', OUT), { recursive: true });
  const ready = k => existsSync(new URL(`.busan-full/${k}/data.json`, ROOT));
  // 매매, 전월세, 분양권·입주권 세 페이지가 모두 같은 모양이에요. 새 자료가 아직 없는 종류는 예전 목록 페이지를 그대로 둬요
  const KP = [
    { kind: 'trade', file: 'index.html', label: '매매 실거래가', title: BUSAN.title, dirs: [''], ok: true, what: '아파트 실거래가, 신고가와 시세 흐름' },
    { kind: 'rent', file: 'rent.html', label: '전월세', title: '부산 아파트 전세·월세 실거래가', dirs: ['jeonse/', 'wolse/'], ok: ready('jeonse') && ready('wolse'), what: '아파트 전세·월세 실거래가와 전세가율' },
    { kind: 'silv', file: 'silv.html', label: '분양권·입주권', title: '부산 분양권·입주권 실거래가', dirs: ['silv/'], ok: ready('silv'), what: '분양권·입주권 실거래가' },
  ];
  for (const k of KP.filter(k => k.ok)) {
    for (const d of k.dirs) { mkdirSync(new URL(`busan/full/${d}`, OUT), { recursive: true }); if (d === 'silv/') copy(`.busan-full/${d}data.json`, `busan/full/${d}data.json`); else withSupply(`.busan-full/${d}data.json`, `busan/full/${d}data.json`, g => [BUSAN.regions[g].code]); copy(`.busan-full/${d}h`, `busan/full/${d}h`); }
    const pages = [...KP.filter(p => p.ok || existsSync(new URL(`busan/${p.file}`, OUT))).map(p => [p.label, p.file, p === k]), ...(PAGES['gosi.html'] ? [['부산 재개발·재건축 고시공고', '../gosi.html']] : []), ['뉴스', '../news.html'], ['명함', '../card.html']];
    const c = { ...base, kind: k.kind, title: k.title, pages }, desc = `${O.name}에서 알려 드리는 부산 16개 구·군 ${k.what}. 매일 새벽 갱신.`;
    writeFileSync(new URL(`busan/${k.file}`, OUT), inject(read('index.html'), c).replaceAll('src="assets/', 'src="../assets/').replaceAll('href="assets/', 'href="../assets/')
      .replace('<!--META-->', [`<meta name="description" content="${attr(desc)}">`, `<meta property="og:title" content="${attr(k.title)}">`, `<meta property="og:description" content="${attr(desc)}">`,
        site && `<meta property="og:url" content="${attr(site)}busan/${k.file === 'index.html' ? '' : k.file}">`, site && `<meta property="og:image" content="${attr(site)}og.png">`].filter(Boolean).join('\n'))
      .replace(/<title>[^<]*<\/title>/, `<title>${attr(k.title)}</title>`));
  }
}
// 부산 전체에서 최근 며칠 동안 계약된 거래를 금액이 높은 순서로 10건 (단지마다 가장 비싼 것 하나)
const GUN = Object.fromEntries(BUSAN.regions.map(r => [r.code, short(r.name)]));
// 분양·입주권(silv)은 모두 전용면적 기준이라 전용 평당가순, 나머지는 거래가격순이에요
const busan = (kind, days, head, keep = () => true) => () => {
  const byPer = kind === 'silv', rank = r => byPer ? (r[3] > 0 ? r[5] / r[3] : 0) : r[5];
  const d = JSON.parse(read(`.busan/${kind}.json`)), end = d.updated.slice(0, 10);
  const from = new Date(Date.parse(end) - (days - 1) * 864e5).toISOString().slice(0, 10), seen = new Set();
  const rows = Object.entries(d.rows).flatMap(([gu, rs]) => rs.map(r => [...r, gu])).filter(r => r[0] >= from && keep(r))
    .sort((a, b) => rank(b) - rank(a) || b[0].localeCompare(a[0]))
    .filter(r => { const k = `${r[7]}|${r[1]}|${r[2]}`; return !seen.has(k) && seen.add(k); }).slice(0, 10);
  return { ...head, rank: true, color: BOX, go: '우리 동네 순위 보기', rows: rows.map(r => ({ name: r[2], place: `${GUN[r[7]] || ''} ${r[1].replace(/(읍|면) .+리$/, '$1')}`.trim(), sub: `${md(r[0])} · 전용 ${Math.round(r[3])}㎡${kind === 'silv' ? ` · ${r[6].slice(0, 2)}` : ''}`, ...(byPer ? { price: perPy(r[5], r[3]), per: eok(r[5]) } : { price: eok(r[5]), per: perPy(r[5], r[3], supOf([r[7]], r[1], r[2], r[3])) }) })), byPer, foot: `최근 ${days === 7 ? '1주일' : '한 달'} · ${md(end)}까지 신고분 · 국토부` };
};
if (has('trade')) await rankBox('trade', busan('trade', 7, { heading: '시세와 정보', reg: '부산 전지역', title: '아파트 실거래가 TOP 10' }), 80);
if (has('rent')) await rankBox('rent', busan('rent', 7, { reg: '부산 전지역', title: '전세가 TOP 10' }, r => !r[6]));
if (has('silv')) await rankBox('silv', busan('silv', 30, { reg: '부산 전지역', title: '분양·입주권 TOP 10', by: '전용면적 평당가 순' }));
// 핸드폰용 순위 페이지: 네이버 블로그 앱에는 옆 칸이 안 보여서, 글에 링크로 걸어요
{
  const T = [['trade', '실거래가', 'busan/', '우리 동네 실거래가 보기'], ['rent', '전세가', 'busan/rent.html', '우리 동네 전월세 보기'], ['silv', '분양·입주권', 'busan/silv.html', '분양권·입주권 더 보기'], ['left', names, './', `${names} 실거래가 더 보기`]]
    .filter(([k]) => TOPS[k]).map(([key, tab, link, go]) => { const { reg, title, by, foot, rows } = TOPS[key]; return { key, tab, link, go, title: `${reg} ${title}`, foot: by ? `${by} · ${foot}` : foot, rows }; });
  if (T.length) writeFileSync(new URL('top.html', OUT), inject(read('top.html')).replace('/*TOP*/null', () => JSON.stringify(T).replace(/</g, '\\u003c'))
    .replace('<!--META-->', ['<meta name="description" content="부산 아파트 실거래가, 전세가, 분양권 순위를 매일 새벽 새로 보여 드려요.">', '<meta property="og:title" content="오늘의 부산 아파트 순위 TOP 10">', '<meta property="og:description" content="실거래가 · 전세가 · 분양권·입주권, 매일 새벽 갱신">', site && `<meta property="og:image" content="${attr(site)}og.png">`].filter(Boolean).join('\n')));
}
console.log('완성:', site || '(주소는 GitHub에서 정해져요)');
