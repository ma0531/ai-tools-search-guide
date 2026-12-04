# -*- coding: utf-8 -*-
"""
Similarweb の「AIチャットボット・ツール」世界ランキングが新しい月に更新されたかを調べるスクリプト。
GitHub Actions から毎日自動で実行され、更新されていたら GitHub の「Issues」に書き込みます
（Issue ができると、GitHub に登録しているメールアドレスに通知が届きます）。

・サイトに反映済みのランキングの月は scripts/ranking_month.txt に書いておきます
  （例：October 2026）。新しいランキングをサイトに反映したら、ここも書き換えてください。
・同じ月の Issue は1回だけ作ります（毎日同じ通知が来ないように）。
"""
import os
import re
import sys
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
MONTH_FILE = ROOT / "scripts" / "ranking_month.txt"
URL = "https://www.similarweb.com/top-websites/ai-chatbots-and-tools/"
HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}
UPDATE_TITLE = "📊 Similarwebのランキングが更新されました（{month}）"
ERROR_TITLE = "⚠️ Similarwebのランキングを読み取れませんでした"
MONTHS_JA = {m: i for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July",
     "August", "September", "October", "November", "December"], start=1)}


def to_ja(month_en):
    """「November 2026」→「2026年11月分」"""
    m = re.match(r"([A-Za-z]+) (\d{4})", month_en)
    if not m or m.group(1) not in MONTHS_JA:
        return month_en
    return f"{m.group(2)}年{MONTHS_JA[m.group(1)]}月分"


def read_page():
    """ページを開いて、ランキングの月と最終更新日を読み取る"""
    r = requests.get(URL, headers=HEADERS, timeout=30)
    r.raise_for_status()
    month = re.search(r"websites for ([A-Z][a-z]+ \d{4})", r.text)
    updated = re.search(r"Last updated\s*:\s*([A-Z][a-z]+ \d{1,2}, \d{4})", r.text)
    if not month:
        raise ValueError("ページの中にランキングの月が見つかりませんでした（ページの作りが変わった可能性があります）")
    return month.group(1), (updated.group(1) if updated else "不明")


# ---------- GitHub の Issues とのやりとり ----------
def api():
    token = os.environ.get("GITHUB_TOKEN")
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not token or not repo:
        return None, None
    return f"https://api.github.com/repos/{repo}/issues", {
        "Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}


def find_issue(title, state):
    url, h = api()
    if not url:
        return None
    r = requests.get(url, headers=h, params={"state": state, "per_page": 100}, timeout=30)
    r.raise_for_status()
    return next((i for i in r.json() if i.get("title") == title and "pull_request" not in i), None)


def create_issue(title, body):
    url, h = api()
    if not url:
        print("（GitHub の外で実行したため、Issue は作りませんでした）")
        return
    res = requests.post(url, headers=h, json={"title": title, "body": body}, timeout=30)
    res.raise_for_status()
    print(f"Issue #{res.json()['number']} を作成しました")


def close_issue(issue, comment):
    url, h = api()
    requests.post(f"{url}/{issue['number']}/comments", headers=h, json={"body": comment}, timeout=30).raise_for_status()
    requests.patch(f"{url}/{issue['number']}", headers=h, json={"state": "closed"}, timeout=30).raise_for_status()


def main():
    known = MONTH_FILE.read_text(encoding="utf-8").strip()

    try:
        month, updated = read_page()
    except Exception as e:  # noqa: BLE001
        print(f"❌ 読み取りに失敗しました：{e}")
        # 失敗の知らせは、開いている Issue がないときだけ作る（毎日届かないように）
        if not find_issue(ERROR_TITLE, "open"):
            create_issue(ERROR_TITLE, "\n".join([
                f"Similarweb のランキングページを自動で読み取れませんでした。",
                "",
                f"- ページ：{URL}",
                f"- 理由：{e}",
                "",
                "Similarweb が自動のアクセスを拒否した可能性があります。",
                "お手数ですが、ブラウザでページを開いて、ランキングの月を確認してください。",
                "（読み取りが直ると、この Issue は自動で閉じます）",
            ]))
        sys.exit(0)

    # 読み取れたら、以前の失敗の Issue は閉じる
    err = find_issue(ERROR_TITLE, "open")
    if err:
        close_issue(err, "✅ 読み取れるようになりました。この Issue を閉じます。")

    print(f"ページのランキング：{month}（最終更新：{updated}）／サイトに反映済み：{known}")
    if month == known:
        print("✅ まだ新しいランキングは出ていません。")
        return

    title = UPDATE_TITLE.format(month=to_ja(month))
    if find_issue(title, "all"):
        print("ℹ️ この月の更新は、すでに Issue でお知らせ済みです。")
        return
    create_issue(title, "\n".join([
        f"Similarweb の「AIチャットボット・ツール」世界ランキングが **{to_ja(month)}** に更新されました。",
        "",
        f"- ページ：{URL}",
        f"- 最終更新日（ページの表示）：{updated}",
        f"- サイトに反映済みのランキング：{to_ja(known)}",
        "",
        "## やること",
        "1. 新しいランキングをもとに、`data/ai-tools.xlsx` の「よく使われる順位」を更新する",
        "2. サイトの説明文（index.html・js/main.js）の「〇年〇月時点」を書き換える",
        f"3. `scripts/ranking_month.txt` を `{month}` に書き換える",
        "",
        "反映が終わったら、この Issue を閉じてください。",
    ]))


if __name__ == "__main__":
    main()
