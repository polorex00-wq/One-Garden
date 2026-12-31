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
