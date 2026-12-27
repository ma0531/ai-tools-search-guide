// AIごとの詳細ページ（ai/〇〇.html）の「検索に戻る」
//  検索画面から来たときだけ、絞り込みの状態を保ったまま戻る（それ以外は普通のリンクとして動く）
document.getElementById('backLink').addEventListener('click', function (e) {
    if (!document.referrer || history.length < 2) return;
    const from = new URL(document.referrer);
    const top = new URL(this.href);
    if (from.origin === top.origin && from.pathname.replace(/index\.html$/, '') === top.pathname.replace(/index\.html$/, '')) {
        e.preventDefault();
        history.back();
    }
});
