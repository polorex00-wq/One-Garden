// 구역마다 단계별 날짜. 부산시 정비사업 통합홈페이지 날짜(assets/zone-steps.json)가 있으면 그것을, 없으면 고시 제목에서 '처음' 고시가 나온 날을 써요
export const STEPS = ['구역 지정', '추진위 승인', '조합설립인가', '사업시행인가', '관리처분인가', '착공', '준공인가', '이전고시'];
const NO = /변경|정정|취소|해제|부분|일부|추가|경미|공람|열람|신청|\(안\)|설명회|예비|중지|폐지|철회/;
const RULE = [[0, /구역\s?(및\s?정비계획\s?)?지정|정비계획.*구역.*지정|지정.*정비계획/], [1, /추진위원회.*승인/], [2, /조합\s?설립\s?인가/], [3, /사업\s?시행\s?(계획)?\s?인가/], [4, /관리처분\s?(계획)?\s?인가/], [6, /준공\s?인가|준공/], [7, /이전\s?고시/]];
// 지금 단계보다 뒤 단계의 날짜는 예전에 멈춘 사업 것일 수 있어서 빼요
const AT = [[/해산|이전/, 7], [/준공/, 6], [/착공/, 5], [/관리처분/, 4], [/사업시행/, 3], [/심의/, 2], [/조합설립/, 2], [/추진위/, 1], [/정비계획|구역/, 0]];
export function stepDates(z, news, both) {
  const max = (AT.find(([r]) => r.test(z.s)) || [, 0])[1], out = {};
  for (const x of news) {
    if (x.y !== '고시') continue;
    const jc = /재건축/.test(x.t), jb = /재개발/.test(x.t);
    if (z.k === '재건축' ? jb || !jc && both : jc || !jb && both) continue; // 이름이 같은 재개발·재건축(예: 명륜2)을 섞지 않아요
    for (const [i, r] of RULE) if (r.test(x.t)) {
      if (/취소/.test(x.t)) (out.x ||= {})[i] = x.d > (out.x?.[i] || '') ? x.d : out.x[i];
      if (i > max || NO.test(x.t) || (i === 0 && /사업\s?시행|관리처분|준공|이전/.test(x.t))) continue;
      (out.a ||= {}); (out.a[i] ||= []).push(x.d);
    }
  }
  const r = []; let last = '';
  for (let i = 0; i < 8; i++) { const c = out.x?.[i] || '', d = (out.a?.[i] || []).filter(d => d > c).sort()[0]; if (d) r.push([i, d]); }
  // 순서가 거꾸로면 어느 쪽이 맞는지 알 수 없어서 둘 다 빼요
  return r.filter(([i, d]) => !r.some(([j, e]) => (j < i && e > d) || (j > i && e < d)));
}
