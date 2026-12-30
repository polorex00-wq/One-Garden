// 부산시 '정비사업 정보'(data.go.kr 3069406, 이용허락범위 제한 없음)를 받아 data/zones.json 에 정리해요. 전화번호는 저장하지 않아요
import { writeFileSync, mkdirSync } from 'node:fs';
const KEY = process.env.SERVICE_KEY; if (!KEY) process.exit(0);
const ROOT = new URL('../', import.meta.url), K = decodeURIComponent(KEY.trim()), all = [];
for (let p = 1; p <= 20; p++) {
  const u = 'https://apis.data.go.kr/6260000/MaintenanceBusinessStatus1/getMaintenanceBusiness1?' + new URLSearchParams({ ServiceKey: K, pageNo: p, numOfRows: 100, resultType: 'json' });
  let b;
  for (let i = 0; i < 4 && !b; i++) try { b = JSON.parse(await (await fetch(u, { signal: AbortSignal.timeout(25000) })).text()).response.body; } catch (e) { await new Promise(r => setTimeout(r, 2000)); }
  if (!b) { console.log('::warning::정비사업 정보를 받지 못했어요. 어제 자료를 그대로 써요'); process.exit(0); }
  let it = b.items?.item || []; if (!Array.isArray(it)) it = [it];
  all.push(...it); if (all.length >= +b.totalCount || !it.length) break;
}
if (all.length < 200) process.exit(0);
// 세대수가 조합원 수와 똑같이 적힌 곳은 잘못 적힌 것일 수 있어 비워요. '1', '4', '미정', '-' 처럼 자리만 채운 값은 비워요
const num = (v, min) => { const n = parseFloat(String(v || '').replace(/,/g, '')); return n >= min ? Math.round(n) : 0; };
const word = v => /[가-힣A-Za-z]{2}/.test(v || '') && !/미정|해당\s?없음/.test(v) ? v.trim() : '';
const items = all.map(x => {
  const full = (x.areaName || '').trim(), m = full.match(/^(.*?)\s*(재개발|재건축|가로주택정비|소규모재건축|소규모재개발)$/);
  return { n: (m ? m[1] : full).replace(/구역$/, ''), k: m ? m[2] : '', s: x.step || '', a: num(x.areaUnit, 500), h: x.generationJoo === x.guildMemNum ? 0 : num(x.generationJoo, 20), c: word(x.contractor), l: /일원|번지/.test(x.location || '') ? x.location.trim() : '' };
}).filter(x => x.n && !/테스트/.test(x.n));
mkdirSync(new URL('data/', ROOT), { recursive: true });
writeFileSync(new URL('data/zones.json', ROOT), JSON.stringify({ day: new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), items }));
console.log('정비사업', items.length, '곳');
