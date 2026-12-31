// 거래의 번지(일부는 1**, 산2* 처럼 가려져요)가 들어갈 수 있는 구역 찾기
export function finder(lots) {
  const by = {};
  for (const [z, g] of Object.entries(lots)) for (const [k, L] of Object.entries(g)) (by[k] ||= []).push([z, L]);
  return (gu, dong, jibun) => {
    const j = jibun.replace(/\s/g, ''), L = by[`${gu}|${dong}`] || [];
    if (!j.includes('*')) return L.filter(([, a]) => a.includes(j)).map(([z]) => z);
    const re = new RegExp(`^${j.split('-')[0].replace(/\*/g, '\\d')}(-\\d+)?$`);
    return L.filter(([, a]) => a.some(x => re.test(x))).map(([z]) => z);
  };
}
// 거래를 구역마다 나눠요. 번지가 가려진 거래는, 그 번지대에서 우리가 아는 번지 가운데 이 구역 것이 열에 하나도 안 되면 빼요.
export function zoneDeals(D, lots, count) {
  const by = {}, out = {}, memo = {};
  for (const [z, g] of Object.entries(lots)) for (const [k, L] of Object.entries(g)) (by[k] ||= []).push([z, L]);
  const find = finder(lots), hit = (gu, dong, j) => memo[`${gu}|${dong}|${j}`] ||= (() => {
    if (!j.includes('*')) return { ok: 1, z: find(gu, dong, j) };
    const p = j.split('-')[0].replace(/\*/g, '\\d'), re = new RegExp(`^${p}(-\\d+)?$`), key = `${gu}|${dong}`;
    const all = Object.entries(count[key] || {}).reduce((a, [b, n]) => a + (re.test(b) ? n : 0), 0) || 1;
    return { ok: 0, z: (by[key] || []).map(([z, L]) => [z, L.filter(x => re.test(x)).length / all]).filter(([, s]) => s >= .1).sort((a, b) => b[1] - a[1]).map(([z]) => z) };
  })();
  for (const [id, rows] of Object.entries(D.m)) { const [k, gu] = id.split('|'); for (const r of rows) { const h = hit(gu, r[1], r[2].replace(/\s/g, '')); for (const z of h.z) (out[z] ||= []).push([...r, k, h.ok, h.ok ? [] : h.z.filter(x => x !== z)]); } }
  for (const L of Object.values(out)) L.sort((a, b) => b[0].localeCompare(a[0]));
  return out;
}
