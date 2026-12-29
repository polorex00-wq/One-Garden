"""부산 전체 아파트 매매·전월세·분양권 실거래가를 모아 .busan/ 에 저장한다(저장소에는 남기지 않고 페이지에만 올린다).
인증키는 환경변수 SERVICE_KEY 로만 받는다."""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))
DATA = Path(__file__).parent.parent / ".busan"
GU = {"26110": "중구", "26140": "서구", "26170": "동구", "26200": "영도구", "26230": "부산진구",
      "26260": "동래구", "26290": "남구", "26320": "북구", "26350": "해운대구", "26380": "사하구",
      "26410": "금정구", "26440": "강서구", "26470": "연제구", "26500": "수영구", "26530": "사상구",
      "26710": "기장군"}
BASE = "https://apis.data.go.kr/1613000/"
# 종류: (서비스 이름, 몇 달치를 보여줄지)
KINDS = {"trade": ("RTMSDataSvcAptTradeDev", 3), "rent": ("RTMSDataSvcAptRent", 2),
         "silv": ("RTMSDataSvcSilvTrade", 6)}


class NoAccess(Exception):
    """이 자료의 활용신청이 안 되어 있거나 인증키가 맞지 않음."""


class Blocked(Exception):
    """서버에 연결 자체가 되지 않음."""


class ApiError(Exception):
    """서버가 오류를 답함(인증키 문제, 신청 안 함, 하루 한도 초과 등)."""


def months(now, n):
    y, m, out = now.year, now.month, []
    for _ in range(n):
        out.append(f"{y}{m:02d}")
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    return out


def num(s):
    s = re.sub(r"[^\d.]", "", s or "")
    return float(s) if s else 0


def parse(kind, xml):
    """(행 목록, 전체 건수, 이 쪽에 담긴 건수). 해제된 거래는 행에서 뺀다."""
    root = ET.fromstring(xml)
    code = (root.findtext(".//resultCode") or root.findtext(".//returnReasonCode") or "").strip()
    if code.strip("0") or not code:
        msg = root.findtext(".//returnAuthMsg") or root.findtext(".//resultMsg") or "알 수 없는 응답"
        raise (NoAccess if code in ("20", "30", "31") else ApiError)(f"{code} {msg}")
    rows, items = [], root.findall(".//item")
    for it in items:
        g = lambda k: (it.findtext(k) or "").strip()
        if g("cdealType").upper() == "O":
            continue
        date = f"{int(g('dealYear')):04d}-{int(g('dealMonth')):02d}-{int(g('dealDay')):02d}"
        row = [date, g("umdNm"), g("aptNm"), num(g("excluUseAr") or g("exclUseAr")), g("floor")]
        if kind == "rent":
            row += [int(num(g("deposit"))), int(num(g("monthlyRent")))]
        elif kind == "silv":
            row += [int(num(g("dealAmount"))), "입주권" if g("ownershipGbn").startswith("입") else "분양권"]
        else:
            row += [int(num(g("dealAmount"))), g("buildYear")]
        rows.append(row)
    return rows, int(root.findtext(".//totalCount") or 0), len(items)


def call(service, key, gu, ym, page):
    q = urllib.parse.urlencode({"serviceKey": key, "LAWD_CD": gu, "DEAL_YMD": ym,
                                "pageNo": page, "numOfRows": 1000})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(f"{BASE}{service}/get{service}?{q}", timeout=20) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise NoAccess(f"HTTP {e.code}") from None
            if e.code < 500:
                raise ApiError(f"HTTP {e.code}") from None  # 주소에 키가 있으므로 원래 오류는 출력하지 않는다
        except OSError:
            pass
        time.sleep(3 * (attempt + 1))
    raise Blocked


def fetch(kind, key, gu, ym):
    rows, page, seen = [], 1, 0
    while True:
        got, total, count = parse(kind, call(KINDS[kind][0], key, gu, ym, page))
        rows += got
        seen += count
        if not count or seen >= total:
            return rows
        page += 1


def previous(kind):
    """지금 페이지에 올라가 있는 지난 자료. 이번에 못 받은 달을 채우는 데 쓴다."""
    site = os.environ.get("SITE_URL", "")
    if not site:
        return {}
    try:
        with urllib.request.urlopen(f"{site}busan/data/{kind}.json", timeout=20) as r:
            return json.loads(r.read())
    except (OSError, ValueError):
        return {}


def main():
    key = urllib.parse.unquote(os.environ.get("SERVICE_KEY", "").strip())
    if not key:
        sys.exit("SERVICE_KEY 가 비어 있습니다. GitHub 저장소의 Secrets 에 인증키를 넣어 주세요.")
    now, problems, blocked = datetime.now(KST), [], 0
    DATA.mkdir(parents=True, exist_ok=True)
    # 중간에 멈춰도 지난 자료가 남도록 먼저 적어 둔다
    olds = {kind: previous(kind) for kind in KINDS}
    for kind, old in olds.items():
        if old.get("rows"):
            (DATA / f"{kind}.json").write_text(json.dumps(old, ensure_ascii=False, separators=(",", ":")), "utf-8")
    for kind, (_, n) in KINDS.items():
        path = DATA / f"{kind}.json"
        old, denied = olds[kind], ""
        if old.get("complete") and old.get("updated", "")[:10] == f"{now:%Y-%m-%d}":
            print(kind, "오늘 이미 다 받았어요")
            continue
        rows, failed = {}, 0
        for gu in GU:
            rows[gu] = []
            for ym in months(now, n):
                try:
                    if denied or blocked >= 3:
                        raise Blocked
                    rows[gu] += fetch(kind, key, gu, ym)
                    blocked = 0
                    continue
                except NoAccess as e:
                    denied = why = f"활용신청 확인 필요 ({e})"
                except Blocked:
                    blocked += not denied
                    why = denied or "연결 안 됨"
                except (ApiError, ET.ParseError, ValueError) as e:
                    why = str(e)
                failed += 1
                problems.append(f"{kind} {GU[gu]} {ym}: {why}")
                # 받지 못한 달은 지난번 자료를 그대로 둔다
                rows[gu] += [r for r in old.get("rows", {}).get(gu, []) if r[0].replace("-", "")[:6] == ym]
            rows[gu].sort(key=lambda r: (r[0], r[5]), reverse=True)
        total = len(GU) * n
        print(kind, f"{total - failed}/{total} 성공,", sum(map(len, rows.values())), "건")
        if failed == total:
            continue
        out = {"updated": f"{now:%Y-%m-%d %H:%M}", "complete": failed == 0, "rows": rows}
        top = sorted((r + [GU[g]] for g, rs in rows.items() for r in rs), key=lambda r: r[5], reverse=True)[:5]
        print("  금액 높은 거래(확인용):", top)
        path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf-8")
    for p in problems[::11]:
        print("실패:", p)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
