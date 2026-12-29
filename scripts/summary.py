"""블로그용 부산 구별 요약표를 data/summary/ 에 만든다.
scripts/busan.py 가 받은 .busan/*.json 을 쓰고, 신고가는 3년 자료(.busan-full/data.json)가 있을 때만 센다."""
import json
from datetime import date, timedelta
from pathlib import Path
from statistics import median

from busan import GU

ROOT = Path(__file__).parent.parent
OUT = ROOT / "data" / "summary"
PY = 3.305785


def load(path):
    try:
        return json.loads((ROOT / path).read_text("utf-8"))
    except (OSError, ValueError):
        return None


def pick(d, start, end, keep=lambda r: True):
    """구 이름 → 기간 안의 행"""
    a, b = str(start), str(end)
    return {GU[g]: [r for r in d["rows"].get(g, []) if a <= r[0] <= b and keep(r)] for g in GU}


def per_py(rows):
    v = [r[5] / (r[3] / PY) for r in rows if r[3]]
    if not v:
        return "-"
    return f"{median(v):,.0f}{'*' if len(v) < 5 else ''}"


def eok(v):
    e, m = divmod(int(v), 10000)
    return ((f"{e}억 " if e else "") + (f"{m:,}만" if m else "")).strip() or "0"


def table(head, rows):
    return ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + ["| " + " | ".join(map(str, r)) + " |" for r in rows] + [""]


def total(by):
    return [r for rs in by.values() for r in rs]


def top(by, n=10):
    rows = sorted(((r, g) for g, rs in by.items() for r in rs), key=lambda x: x[0][5], reverse=True)[:n]
    return table(["계약일", "구", "동", "단지", "전용㎡", "층", "금액"],
                 [[r[0], g, r[1], r[2], round(r[3]), r[4], eok(r[5])] for r, g in rows])


def compare(title, d, cur, prev, keep=lambda r: True):
    """구별 건수와 평당가(중앙값). prev 가 None 이면 비교 없이"""
    now = pick(d, *cur, keep)
    old = pick(d, *prev, keep) if prev else None
    groups = sorted(now, key=lambda g: len(now[g]), reverse=True)
    head = ["구·군", "건수", "평당가(만원)"] + (["직전 건수", "직전 평당가"] if old else [])
    rows = [[g, len(now[g]), per_py(now[g])] + ([len(old[g]), per_py(old[g])] if old else []) for g in groups]
    rows.append(["**부산 전체**", len(total(now)), per_py(total(now))] + ([len(total(old)), per_py(total(old))] if old else []))
    return [f"### {title}", ""] + table(head, rows)


def records(start, end):
    d = load(".busan-full/data.json")
    if not d:
        return ["### 신고가", "", "3년 자료가 없어 이번에는 세지 못했어요.", ""]
    base, found = date.fromisoformat(d["base"]), []
    for p, a, area, floor, price, off, _, flag, prev, *_ in d["D"]:
        day = base + timedelta(days=off)
        if start <= day <= end and prev and price > prev and not flag & 2:
            pt = d["pts"][p]
            found.append((price - prev, str(day), GU.get(pt[4], pt[4]), pt[0], d["apts"][a], area, floor, price, flag & 1))
    by = {}
    for f in found:
        by[f[2]] = by.get(f[2], 0) + 1
    out = [f"### 신고가 {len(found)}건 (최근 3년 최고가를 넘은 거래)", ""]
    out += table(["구·군", "건수"], sorted(by.items(), key=lambda x: -x[1]))
    out += table(["계약일", "구", "동", "단지", "전용㎡", "층", "금액", "오른 금액", "비고"],
                 [[x[1], x[2], x[3], x[4], round(x[5]), x[6], eok(x[7]), eok(x[0]), "직거래" if x[8] else ""]
                  for x in sorted(found, reverse=True)[:15]])
    return out


def main():
    data = {k: load(f".busan/{k}.json") for k in ("trade", "rent", "silv")}
    state = ", ".join(f"{k}={'없음' if not d else str(sum(map(len, d['rows'].values()))) + '건 ' + d.get('updated', '')}" for k, d in data.items())
    print(f"::notice::요약 입력 자료: {state}")
    if not data["trade"]:
        print("매매 자료가 없어서 요약을 건너뜁니다")
        return
    OUT.mkdir(parents=True, exist_ok=True)
    end = date.fromisoformat(data["trade"]["updated"][:10])
    notes = [f"- 자료 기준: {data['trade']['updated']} 까지 신고분 (국토교통부)",
             "- 신고 기한이 계약 후 30일이라 최근 거래는 덜 들어와 있어요. 건수가 줄었다고 단정하지 마세요.",
             "- 평당가는 전용면적 기준 중앙값. `*` 는 5건 미만이라 참고만. 해제 거래는 뺐어요."]
    notes += [f"- ⚠ {k} 자료는 일부를 받지 못했어요." if d else f"- ⚠ {k} 자료가 없어요."
              for k, d in data.items() if not d or not d.get("complete")]
    jeonse, wolse = (lambda r: not r[6]), (lambda r: r[6])

    # 주간: 최근 7일 거래 + 최근 30일 흐름
    w = (end - timedelta(days=6), end)
    m30, p30 = (end - timedelta(days=29), end), (end - timedelta(days=59), end - timedelta(days=30))
    out = [f"# 주간 부산 실거래 ({w[0]} ~ {w[1]})", ""] + notes + [""]
    out += ["### 최근 7일 매매 금액 높은 거래", ""] + top(pick(data["trade"], *w))
    out += records(*w)
    out += compare("구별 매매: 최근 30일 (직전 30일과 비교)", data["trade"], m30, p30)
    if data["rent"]:
        out += compare("구별 전세: 최근 30일 (평당 보증금)", data["rent"], m30, None, jeonse)
        out += table(["월세 계약 (최근 30일)"], [[len(total(pick(data["rent"], *m30, wolse)))]])
    if data["silv"]:
        out += compare("구별 분양권·입주권: 최근 30일", data["silv"], m30, p30)
    (OUT / "weekly.md").write_text("\n".join(out), "utf-8")

    # 월간: 지난달과 지지난달
    last_end = end.replace(day=1) - timedelta(days=1)
    last = (last_end.replace(day=1), last_end)
    before_end = last[0] - timedelta(days=1)
    before = (before_end.replace(day=1), before_end)
    out = [f"# 월간 부산 구별 분석 ({last[0]:%Y년 %m월})", ""] + notes + [""]
    out += compare("매매 (전달과 비교)", data["trade"], last, before)
    out += ["### 매매 금액 높은 거래", ""] + top(pick(data["trade"], *last))
    if data["rent"]:
        out += compare("전세 (평당 보증금)", data["rent"], last, None, jeonse)
    if data["silv"]:
        out += compare("분양권·입주권 (전달과 비교)", data["silv"], last, before)
    (OUT / "monthly.md").write_text("\n".join(out), "utf-8")
    print("요약표 완성:", end)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # 실행 기록에서 원인을 볼 수 있게 남긴다
        import traceback
        where = traceback.extract_tb(e.__traceback__)[-1]
        print(f"::error::요약표 실패: {type(e).__name__} {e} ({where.lineno}번째 줄)")
        raise
