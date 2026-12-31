#!/usr/bin/env python3
"""해나무한의원 홈페이지 매일 자동 점검 (AI를 쓰지 않아 토큰 비용 없음).

사용법: daily_check.py [--base https://suntree365.com] [--out report.md]
문제가 있으면 종료 코드 1, 없으면 0. 결과는 쉬운 한국어로 출력한다.
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit

SITE = "https://suntree365.com"
KST = timezone(timedelta(hours=9))
ADDRESS = "경기도 화성시 동탄구 동탄솔빛로 47, 능동프라자 2층 203호"
PHONE = "03180033653"
DOCTORS = {"김성수", "박세운", "최영재"}
# 환자에게 링크로만 주는 페이지: 검색에 나오지 않아야 한다.
PRIVATE_PAGES = ["/suntreeDT/", "/suntreeTA/"]
# 의료광고 금지 표현, 지금 맞지 않는 정보, 형님이 빼기로 한 안내.
BANNED = ["완치", "최고의", "100%", "부작용 없", "치료 후기", "환자 후기", "전후 사진", "할인",
          "노정호", "동탄2동", "suntree365.modoo.at", "suntree365.qshop.ai",
          "다른 의료기관의 진료", "큰 병원", "응급실"]
# "~하고.", "~하며."처럼 말하다 끊긴 문장.
CUT_SENTENCE = re.compile(r"[^.!?]{0,30}(?:하고|살피고|이며|하며|으며|하지만|거나)\.(?=\s|$)")
UNTIL = re.compile(r"(20\d\d)년 (\d{1,2})월 (\d{1,2})일까지")
SKIP_SCHEMES = ("tel:", "mailto:", "sms:", "data:", "javascript:")


class Page(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links, self.ids, self.no_alt = [], set(), []
        self.texts, self.jsonld, self.robots = [], [], ""
        self._raw = None
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.add(a["id"])
        for key in ("href", "src"):
            if a.get(key):
                self.links.append(a[key])
        for part in (a.get("srcset") or "").split(","):
            if part.strip():
                self.links.append(part.split()[0])
        if tag == "img" and "alt" not in a:
            self.no_alt.append(a.get("src", "?"))
        if tag == "meta" and (a.get("name") or "").lower() == "robots":
            self.robots = a.get("content") or ""
        if tag in ("script", "style"):
            self._raw = "ld" if a.get("type") == "application/ld+json" else "skip"
            if self._raw == "ld":
                self.jsonld.append("")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._raw = None

    def handle_data(self, data):
        if self._raw == "ld":
            self.jsonld[-1] += data
        elif self._raw is None and data.strip():
            self.texts.append(data.strip())


class Checker:
    def __init__(self, base, today):
        self.base, self.today = base.rstrip("/"), today
        self.problems, self.cache, self.pages = [], {}, {}

    def fail(self, where, what):
        item = (where, what)
        if item not in self.problems:
            self.problems.append(item)

    def get(self, path):
        """(상태 코드, 본문). 잠깐의 통신 오류로 알림이 가지 않게 세 번까지 시도한다."""
        if path in self.cache:
            return self.cache[path]
        result = (0, b"")
        for attempt in range(3):
            if attempt:
                time.sleep(5 * attempt)
            try:
                req = urllib.request.Request(self.base + path, headers={"User-Agent": "site-daily-check"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    result = (r.status, r.read())
                break
            except urllib.error.HTTPError as e:
                result = (e.code, b"")
                if e.code == 404:
                    break
            except OSError:
                result = (0, b"")
        self.cache[path] = result
        return result

    def load(self, path):
        status, body = self.get(path)
        if status != 200:
            self.fail(path, f"페이지가 열리지 않습니다 (응답 {status or '없음'})")
            return None
        page = self.pages[path] = Page(body.decode("utf-8", "replace"))
        return page

    def check_links(self, path, page):
        for link in page.links:
            if link.startswith(SKIP_SCHEMES):
                continue
            url = urlsplit(urljoin(SITE + path, link))
            if url.netloc != urlsplit(SITE).netloc:
                continue
            target = url.path or "/"
            if self.get(target)[0] != 200:
                self.fail(path, f"깨진 링크 또는 이미지: {link}")
            elif url.fragment and target in self.pages:
                if unquote(url.fragment) not in self.pages[target].ids:
                    self.fail(path, f"눌러도 이동하지 않는 링크: {link}")

    def check_content(self, path, page):
        text = " ".join(page.texts)
        # Check each address independently, including contact panels and footers.
        flat = re.sub(r"\s+", "", text)
        for detail in flat.split("동탄솔빛로47,능동프라자2층203호")[1:]:
            if not re.match(r"(?:\(?나루마을새마을금고옆\)?)?거기부동산·케로케로동탄점이있는건물", detail):
                self.fail(path, "주소마다 거기부동산·케로케로동탄점 안내가 있는지 확인해 주세요.")
                break
        for word in BANNED:
            if word in text:
                self.fail(path, f"확인이 필요한 표현: “{word}”")
        for chunk in page.texts:
            for m in CUT_SENTENCE.finditer(chunk):
                self.fail(path, f"중간에 끊긴 문장: “…{m.group(0).strip()}”")
        for y, m, d in UNTIL.findall(text):
            if date(int(y), int(m), int(d)) < self.today:
                self.fail(path, f"날짜가 지난 안내: “{y}년 {m}월 {d}일까지”")
        for src in page.no_alt:
            self.fail(path, f"이미지 설명(alt)이 없습니다: {src}")
        for block in page.jsonld:
            try:
                json.loads(block)
            except ValueError:
                self.fail(path, "검색엔진용 정보(JSON-LD)에 오류가 있습니다")

    def check_home(self, page):
        text = " ".join(page.texts)
        if ADDRESS not in text:
            self.fail("/", "표준 주소가 보이지 않습니다")
        if not any(l.startswith("tel:") and re.sub(r"\D", "", l) == PHONE for l in page.links):
            self.fail("/", "전화 걸기 링크가 없거나 번호가 다릅니다")
        if not any("booking.naver.com/booking/13/bizes/280075" in l for l in page.links):
            self.fail("/", "네이버 예약 링크가 없습니다")
        flat = re.sub(r"\s+", "", text)
        for label, hours in (("평일", "09:30—20:00"), ("토요일", "09:30—16:00"), ("일요일·공휴일", "09:30—15:00")):
            if hours not in flat.replace("–", "—"):
                self.fail("/", f"{label} 진료시간({hours})이 보이지 않습니다")

    def check_schedule(self):
        status, body = self.get("/schedule.json")
        try:
            data = json.loads(body) if status == 200 else None
            weekly = data["weekly"]
            names = {n for d in weekly.values() for n in d}
        except (ValueError, TypeError, KeyError, AttributeError):
            self.fail("진료 일정", "진료 일정 파일(schedule.json)을 읽을 수 없습니다")
            return
        if names - DOCTORS:
            self.fail("진료 일정", f"현재 원장님이 아닌 이름이 있습니다: {', '.join(sorted(names - DOCTORS))}")
        # The weekly roster recurs. The last publication month is not an expiry.
        if data.get("confirmed") is not True:
            self.fail("진료 일정", "진료 일정이 아직 확정되지 않았습니다.")
        if set(weekly) != set("0123456") or not isinstance(data.get("overrides"), dict):
            self.fail("진료 일정", "기본 진료 요일 또는 날짜별 변경 일정 형식을 확인해 주세요.")

    def check_calendar(self):
        """12월에는 다음 해 공휴일 목록이 들어 있는지 확인한다."""
        year = self.today.year + (self.today.month == 12)
        if f'"{year}": {{' not in self.get("/site.js")[1].decode("utf-8", "replace"):
            self.fail("진료 일정", f"{year}년 공휴일 목록이 없습니다")

    def run(self):
        status, body = self.get("/sitemap.xml")
        paths = [urlsplit(u).path or "/" for u in re.findall(r"<loc>\s*(.*?)\s*</loc>", body.decode("utf-8", "replace"))]
        if status != 200 or not paths:
            self.fail("/sitemap.xml", "사이트맵을 읽을 수 없습니다")
        public = list(dict.fromkeys(["/"] + paths))
        for path in public + PRIVATE_PAGES:
            self.load(path)
        for path, page in self.pages.items():
            hidden = "noindex" in page.robots
            if path in PRIVATE_PAGES and not hidden:
                self.fail(path, "환자용 페이지인데 검색에 나오도록 되어 있습니다")
            if path not in PRIVATE_PAGES and hidden:
                self.fail(path, "검색에 나와야 하는 페이지가 숨겨져 있습니다")
            self.check_links(path, page)
            self.check_content(path, page)
        if "/" in self.pages:
            self.check_home(self.pages["/"])
        self.check_schedule()
        self.check_calendar()
        return self.problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=SITE)
    ap.add_argument("--today", type=date.fromisoformat, default=datetime.now(KST).date())
    ap.add_argument("--out")
    args = ap.parse_args()
    checker = Checker(args.base, args.today)
    problems = checker.run()
    if problems:
        report = f"홈페이지 점검에서 확인할 것이 {len(problems)}건 있습니다.\n\n"
        report += "\n".join(f"- **{where}**: {what}" for where, what in problems)
    else:
        report = f"문제 없음: 페이지 {len(checker.pages)}개를 확인했습니다."
    print(report)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(report + "\n")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
