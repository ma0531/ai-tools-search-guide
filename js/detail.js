// ==========================================
// AIの詳細ページ（detail.html?ai=AI名）
//  ・検索サイト向けの ai/〇〇.html も、このファイルの render() を使って作る（scripts/build_pages.mjs）
//  ・data/details.json：詳しい情報（モデル・料金・独自機能・使い方など）、英語は data/details-en.json
//  ・data/top10.json → 見つからなければ data/ai-tools.json：基本情報（URL・会社など）
// ==========================================

// 表示する言語（トップページで選んだ言語を引き継ぐ）
const LANG = (function () {
    const p = new URLSearchParams(location.search).get('lang');
    if (p === 'en' || p === 'ja') return p;
    try { const s = localStorage.getItem('lang'); if (s === 'en' || s === 'ja') return s; } catch (e) {}
    return (navigator.language || 'ja').toLowerCase().startsWith('ja') ? 'ja' : 'en';
})();
const isEn = LANG === 'en';

// 画面の見出しなど（enNote は、英訳がないAIを日本語で表示するときだけ出す）
const L = isEn ? {
    back: '← Back to search', loading: 'Loading…', notFound: 'Details for this AI are not available yet.',
    enNote: 'The details for this AI are currently available in Japanese only.',
    forTitle: 'Who it is for', personal: 'Personal', business: 'Business',
    uniqueTitle: 'What makes it special', modelsTitle: 'Models', plansTitle: 'Plans and pricing',
    colModel: 'Model', colPlan: 'Plan', colText: 'Features', colPrice: 'Price', colWho: 'For',
    howtoTitle: 'How to use it', diagramCap: 'Screen layout (simplified illustration, not the actual screen)',
    stepsTitle: 'Steps', cautionTitle: 'Things to know', sourcesTitle: 'Sources',
    checked: d => `Information checked on ${d}. Prices and features change often, so please check the official site before subscribing.`,
    official: 'Open official site', pricing: 'Official pricing page', newTab: ' (new tab)', typeHere: 'Type a message…'
} : {
    back: '← 検索に戻る', loading: '読み込み中…', notFound: 'このAIの詳しい情報はまだ準備中です。',
    enNote: '',
    forTitle: '個人向け？法人向け？', personal: '個人向け', business: '法人向け',
    uniqueTitle: 'ここが他にない！', modelsTitle: 'モデルの種類と特徴', plansTitle: '料金プラン',
    colModel: 'モデル', colPlan: '使えるプラン', colText: '特徴', colPrice: '料金', colWho: '対象',
    howtoTitle: 'かんたんな使い方', diagramCap: '画面のつくり（実際の画面を簡単にした図です）',
    stepsTitle: '使う手順', cautionTitle: '使うときの注意', sourcesTitle: '情報の出典',
    checked: d => `情報の確認日：${d}。料金や機能はよく変わるため、契約する前に必ず公式サイトで確認してください。`,
    official: '公式サイトを開く', pricing: '公式の料金ページ', newTab: '（新しいタブ）', typeHere: 'メッセージを入力…'
};

// 名前が変わったAI（以前の名前のURLでも開けるように）
const RENAMED = { 'Cursor': 'Grok Build（旧Cursor）', 'Le Chat': 'Mistral Vibe（旧Le Chat）' };

// 英語表示のときの国名・会社名（ai-tools.json は日本語のため）
const COUNTRY_EN = {
    'アメリカ': 'USA', '中国': 'China', 'フランス': 'France', 'シンガポール': 'Singapore', '韓国': 'South Korea',
    'スウェーデン': 'Sweden', 'ドイツ': 'Germany', 'イスラエル': 'Israel', 'トルコ': 'Turkey', 'ベトナム': 'Vietnam',
    '日本': 'Japan', 'イギリス': 'UK', 'カナダ': 'Canada', 'インド': 'India'
};
function companyLine(tool) {
    if (!isEn) return `${tool.company}（${tool.country}）`;
    return `${tool.company.replace(/（旧(.+?)）/, ' (formerly $1)')} (${COUNTRY_EN[tool.country] || tool.country})`;
}

// 詳細ページのファイル名（例：「Grok Build（旧Cursor）」→ grok-build）。js/main.js にも同じものがある
function pageSlug(name) {
    return name.replace(/（.*?）/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(url + ': ' + r.status); return r.json(); });
}
function formatDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return s || '';
    if (isEn) return new Date(Date.UTC(m[1], m[2] - 1, m[3])).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
    return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}
function extLink(url, text, cls = '') {
    return `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}<span class="sr-only">${L.newTab}</span></a>`;
}

// 基本情報（URL・会社・国）を探す：まず軽いTOP10のデータ、なければ全件のデータ
function findTool(name) {
    return getJSON('data/top10.json')
        .then(d => d.tools.find(t => t.name === name) || Promise.reject())
        .catch(() => getJSON('data/ai-tools.json').then(d => d.tools.find(t => t.name === name)));
}

// 詳しい情報を読む：英語表示では英訳を使い、英訳がなければ日本語で表示する
function loadDetail(name) {
    const pick = data => {
        const d = data.tools[name];
        return d ? { d, checked: d.checked || data.lastChecked } : null;
    };
    const ja = () => getJSON('data/details.json').then(pick);
    if (!isEn) return ja();
    return getJSON('data/details-en.json').then(pick).catch(() => null)
        .then(r => r || ja().then(j => j && { ...j, untranslated: true }));
}

// ページの上下にある決まった文章（detail.html に日本語で書いてあるもの）を英語にする
function translateFrame() {
    document.documentElement.lang = 'en';
    document.title = 'AI details | AI Site Finder';
    document.querySelector('.ai-disclaimer').textContent = '⚠️This site was created with generative AI and may contain inaccurate information.⚠️';
    const foot = document.querySelectorAll('footer p');
    foot[0].textContent = '© 2026 AI Site Finder';
    foot[1].textContent = 'AI Site Finder by まーくん';
}

document.addEventListener('DOMContentLoaded', function () {
    const back = document.getElementById('backLink');
    back.textContent = L.back;
    back.href = `index.html?lang=${LANG}`;
    // 検索画面から来たときは、絞り込みの状態を保ったまま戻る
    back.addEventListener('click', function (e) {
        if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) {
            e.preventDefault();
            history.back();
        }
    });
    if (isEn) translateFrame();

    const main = document.getElementById('detail');
    main.innerHTML = `<p class="detail-loading">${L.loading}</p>`;
    const asked = new URLSearchParams(location.search).get('ai') || '';
    const name = RENAMED[asked] || asked;

    Promise.all([loadDetail(name), findTool(name)])
        .then(([detail, tool]) => {
            if (!detail || !tool) throw new Error('not found: ' + name);
            render(main, tool, detail.d, detail.checked, detail.untranslated);
            // 検索サイトには、AIごとのページ（ai/〇〇.html）を正式なページとして伝える
            const link = document.createElement('link');
            link.rel = 'canonical';
            link.href = new URL(`${isEn ? 'en/' : ''}ai/${pageSlug(name)}.html`, location.href).href;
            document.head.appendChild(link);
        })
        .catch(err => {
            console.error(err);
            main.innerHTML = `<section class="detail-card"><p>${L.notFound}</p><p><a href="index.html">${L.back}</a></p></section>`;
        });
});

function render(main, tool, d, lastChecked, untranslated) {
    const displayName = isEn && tool.nameEn ? tool.nameEn : tool.name;
    document.title = `${displayName}の料金・使い方・特徴｜AIサイト検索ガイド`;
    if (isEn) document.title = `${displayName}: pricing, models and how to use it | AI Site Finder`;

    const rank = tool.rank ? `<span class="rank-badge"><span aria-hidden="true">👑 </span>${isEn ? `#${tool.rank} most used` : `よく使われる順位 ${tool.rank}位`}</span>` : '';

    main.innerHTML = `
        ${untranslated ? `<p class="detail-en-note">${L.enNote}</p>` : ''}
        <header class="detail-hero">
            ${rank}
            <h1>${esc(displayName)}</h1>
            <p class="detail-company">${esc(companyLine(tool))}</p>
            <p class="detail-summary">${esc(d.summary)}</p>
            <div class="detail-hero-actions">
                ${extLink(tool.url, L.official + ' →', 'open-btn')}
                ${d.pricingUrl && d.pricingUrl !== tool.url ? extLink(d.pricingUrl, L.pricing, 'detail-btn') : ''}
            </div>
        </header>

        <nav class="detail-toc" aria-label="${isEn ? 'Contents' : 'このページの目次'}">
            <a href="#sec-unique">${L.uniqueTitle}</a>
            <a href="#sec-models">${L.modelsTitle}</a>
            <a href="#sec-plans">${L.plansTitle}</a>
            <a href="#sec-howto">${L.howtoTitle}</a>
        </nav>

        <section class="detail-card" aria-labelledby="sec-for">
            <h2 id="sec-for"><span aria-hidden="true">👥 </span>${L.forTitle}</h2>
            <p class="for-badges">
                <span class="for-badge ${d.for.personal ? 'on' : 'off'}">${d.for.personal ? '✅' : '—'} ${L.personal}</span>
                <span class="for-badge ${d.for.business ? 'on' : 'off'}">${d.for.business ? '✅' : '—'} ${L.business}</span>
            </p>
            <p>${esc(d.for.text)}</p>
        </section>

        <section class="detail-card" aria-labelledby="sec-unique">
            <h2 id="sec-unique"><span aria-hidden="true">🌟 </span>${L.uniqueTitle}</h2>
            <div class="unique-grid">
                ${d.unique.map((u, i) => `
                    <div class="unique-item">
                        <h3><span class="unique-no" aria-hidden="true">${i + 1}</span>${esc(u.title)}</h3>
                        <p>${esc(u.text)}</p>
                    </div>`).join('')}
            </div>
        </section>

        <section class="detail-card" aria-labelledby="sec-models">
            <h2 id="sec-models"><span aria-hidden="true">🧠 </span>${L.modelsTitle}</h2>
            <div class="table-scroll">
                <table class="detail-table">
                    <thead><tr><th scope="col">${L.colModel}</th><th scope="col">${L.colPlan}</th><th scope="col">${L.colText}</th></tr></thead>
                    <tbody>
                        ${d.models.map(m => `<tr><th scope="row">${esc(m.name)}</th><td class="nowrap">${esc(m.plan)}</td><td>${esc(m.text)}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            ${d.modelNote ? `<p class="detail-note">💡 ${esc(d.modelNote)}</p>` : ''}
        </section>

        <section class="detail-card" aria-labelledby="sec-plans">
            <h2 id="sec-plans"><span aria-hidden="true">💴 </span>${L.plansTitle}</h2>
            <div class="table-scroll">
                <table class="detail-table">
                    <thead><tr><th scope="col">${L.colPlan}</th><th scope="col">${L.colPrice}</th><th scope="col">${L.colWho}</th><th scope="col">${L.colText}</th></tr></thead>
                    <tbody>
                        ${d.plans.map(p => `<tr>
                            <th scope="row">${esc(p.name)}</th>
                            <td class="price">${esc(p.price)}</td>
                            <td><span class="who-badge ${/法人|開発|Business|Developers/.test(p.who) ? 'biz' : 'personal'}">${esc(p.who)}</span></td>
                            <td>${esc(p.text)}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
            ${d.priceNote ? `<p class="detail-note">💡 ${esc(d.priceNote)}</p>` : ''}
        </section>

        <section class="detail-card" aria-labelledby="sec-howto">
            <h2 id="sec-howto"><span aria-hidden="true">🛠️ </span>${L.howtoTitle}</h2>
            <div class="howto-wrap">
                <figure class="mock-figure">
                    ${mockScreen(displayName, d.marks || [])}
                    <figcaption>${L.diagramCap}</figcaption>
                </figure>
                <ol class="mock-legend">
                    ${(d.marks || []).map((m, i) => `<li><span class="mark-no" aria-hidden="true">${i + 1}</span>${esc(m.label)}</li>`).join('')}
                </ol>
            </div>
            <h3 class="steps-title">${L.stepsTitle}</h3>
            <ol class="detail-steps">
                ${d.steps.map(s => `<li>${esc(s)}</li>`).join('')}
            </ol>
        </section>

        ${d.cautions && d.cautions.length ? `
        <section class="detail-card caution" aria-labelledby="sec-caution">
            <h2 id="sec-caution"><span aria-hidden="true">⚠️ </span>${L.cautionTitle}</h2>
            <ul>${d.cautions.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
        </section>` : ''}

        <section class="detail-card sources" aria-labelledby="sec-sources">
            <h2 id="sec-sources"><span aria-hidden="true">📚 </span>${L.sourcesTitle}</h2>
            <ul>${(d.sources || []).map(s => `<li>${extLink(s.url, s.label)}</li>`).join('')}</ul>
            <p class="detail-checked">${esc(L.checked(formatDate(lastChecked)))}</p>
        </section>`;
}

// ---------- 使い方の図：チャット画面を簡単にした絵に、番号の印を付ける ----------
// marks の at（top / plus / input / toggle / mic）の場所に、並び順の番号を表示する
function mockScreen(name, marks) {
    const no = {};
    const text = {};
    marks.forEach((m, i) => { no[m.at] = i + 1; text[m.at] = String(m.label).split(/：|: /)[0]; });
    const pin = at => no[at] ? `<span class="mark-no pin" aria-hidden="true">${no[at]}</span>` : '';
    return `
        <div class="mock" role="img" aria-label="${esc(name)} ${esc(L.diagramCap)}">
            <div class="mock-top">
                <span class="mock-title">${esc(name)}</span>
                ${no.top ? `<span class="mock-chip">${pin('top')}${esc(text.top)} ▾</span>` : ''}
            </div>
            <div class="mock-body">
                <div class="bubble user">${isEn ? 'Summarize this PDF in 3 points' : 'このPDFを3行でまとめて'}</div>
                <div class="bubble ai">${isEn ? 'Sure! Here are the key points…' : 'はい、ポイントは次の3つです…'}</div>
            </div>
            <div class="mock-input">
                ${no.plus ? `<span class="mock-btn">${pin('plus')}＋</span>` : ''}
                <span class="mock-field">${pin('input')}${L.typeHere}</span>
                ${no.toggle ? `<span class="mock-chip small">${pin('toggle')}${esc(text.toggle)}</span>` : ''}
                ${no.mic ? `<span class="mock-btn">${pin('mic')}🎤</span>` : ''}
                <span class="mock-btn send">↑</span>
            </div>
        </div>`;
}
