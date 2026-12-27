// AIごとの詳細ページ（ai/〇〇.html、en/ai/〇〇.html）、一覧ページ、sitemap.xml を作る
//  使い方：node scripts/build_pages.mjs
//  ・中身は js/detail.js の表示処理をそのまま使って作るので、detail.html と同じ内容になる
//  ・data/ や js/detail.js が変わると GitHub Actions が自動で実行する。できたHTMLは直接編集しない
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ma0531.github.io/ai-tools-search-guide/';
const read = f => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const json = f => JSON.parse(read(f));

const { tools, lastUpdated } = json('data/ai-tools.json');
const details = { ja: json('data/details.json'), en: json('data/details-en.json') };
const code = read('js/detail.js');
const frame = read('detail.html');

// detail.js を、言語ごとにブラウザの代わりの環境で読み込む
function load(lang) {
    const ctx = vm.createContext({
        URLSearchParams, URL, Date, console,
        location: { search: `?lang=${lang}`, origin: '' }, navigator: { language: lang },
        document: { title: '', addEventListener() {} }
    });
    vm.runInContext(code + '\n;this.api = { render, esc, pageSlug, L };', ctx);
    return { ...ctx.api, ctx };
}

// Googleアナリティクスなど、head の共通部分は detail.html のものを使う
const headScripts = frame.slice(frame.indexOf('<!-- 自分のアクセスをGA4'), frame.indexOf('</head>')).trim();
const icon = frame.match(/<link rel="icon"[^\n]*/)[0];
const fonts = [...frame.matchAll(/<link [^\n]*fonts\.g[^\n]*/g)].map(m => m[0]).join('\n    ');
if (!headScripts.includes('gtag')) throw new Error('detail.html の head から共通部分を取り出せませんでした');

const TEXT = {
    ja: {
        dir: 'ai/', up: '../', site: 'AIサイト検索ガイド', back: '← 検索に戻る', other: 'English', locale: 'ja_JP',
        warn: '⚠️このサイトは生成AIで作成してますので、誤情報が含まれてる可能性があります。⚠️',
        foot: ['© 2026 AIサイト検索ガイド', 'AI検索ガイド by まーくん'],
        desc: (n, s) => `${n}の料金プラン、モデルの種類、使い方、注意点を分かりやすく解説。${s}`,
        more: '他のAIの料金・使い方', list: '📖 一覧を見る',
        hubTitle: n => `よく使われるAIの料金・使い方一覧（${n}件）`,
        hubLead: '世界でよく使われているAIについて、料金プラン・モデルの種類・使い方・注意点をまとめています。名前を選ぶと、詳しい情報が見られます。',
        rank: r => `${r}位 `
    },
    en: {
        dir: 'en/ai/', up: '../../', site: 'AI Site Finder', back: '← Back to search', other: '日本語', locale: 'en_US',
        warn: '⚠️This site was created with generative AI and may contain inaccurate information.⚠️',
        foot: ['© 2026 AI Site Finder', 'AI Site Finder by まーくん'],
        desc: (n, s) => `${n}: plans and pricing, models, how to use it and things to know. ${s}`,
        more: 'Pricing and how-to for other AIs', list: '📖 See the full list',
        hubTitle: n => `Pricing and how-to guides for ${n} popular AIs`,
        hubLead: 'Plans, models, how to use them and things to know for the most-used AIs in the world. Choose a name to see the details.',
        rank: r => `#${r} `
    }
};
const cut = (s, n) => s.length <= n ? s : s.slice(0, n - 1) + '…';

function page(lang, file, { title, desc, body, esc }) {
    const t = TEXT[lang], url = l => SITE + TEXT[l].dir + file;
    const other = lang === 'ja' ? 'en' : 'ja';
    return `<!DOCTYPE html>
<!-- このファイルは scripts/build_pages.mjs が自動で作ります。直接編集しないでください -->
<html lang="${lang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <link rel="canonical" href="${url(lang)}">
    <link rel="alternate" hreflang="ja" href="${url('ja')}">
    <link rel="alternate" hreflang="en" href="${url('en')}">
    <link rel="alternate" hreflang="x-default" href="${url('ja')}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:url" content="${url(lang)}">
    <meta property="og:image" content="${SITE}images/ogp.png">
    <meta property="og:locale" content="${t.locale}">
    <meta name="twitter:card" content="summary_large_image">
    ${icon}
    ${fonts}
    <link rel="stylesheet" href="${t.up}css/style.css">
    <link rel="stylesheet" href="${t.up}css/detail.css">
    ${headScripts}
</head>
<body id="top">
    <div class="container detail-container">
        <div class="top-bar">
            <div class="top-left">
                <a class="back-link" id="backLink" href="${t.up}index.html?lang=${lang}">${t.back}</a>
                <a class="back-link" href="${t.up}${TEXT[other].dir}${file}" lang="${other}" hreflang="${other}">🌐 ${t.other}</a>
                <p class="ai-disclaimer">${t.warn}</p>
            </div>
        </div>

        <main id="detail" class="detail-main">${body}
        </main>

        <footer>
            <p>${t.foot[0]}</p>
            <p>${t.foot[1]}</p>
        </footer>
    </div>
    <script src="${t.up}js/back-link.js"></script>
</body>
</html>
`.replace(/[ \t]+$/gm, '');
}

const names = Object.keys(details.ja.tools);
const byName = new Map(tools.map(t => [t.name, t]));
const missing = names.filter(n => !byName.has(n) || !details.en.tools[n]);
if (missing.length) throw new Error('ai-tools.json か details-en.json に見つからないAIがあります：' + missing.join('、'));
names.sort((a, b) => (byName.get(a).rank || 999) - (byName.get(b).rank || 999));

const checkedOf = (lang, n) => details[lang].tools[n].checked || details[lang].lastChecked;
const urls = [{ loc: SITE, date: lastUpdated }];
for (const lang of ['ja', 'en']) {
    const { render, esc, pageSlug, ctx } = load(lang);
    const t = TEXT[lang], out = new Map();
    const nameOf = n => lang === 'en' && byName.get(n).nameEn || n;
    const slugs = names.map(pageSlug);
    if (new Set(slugs).size !== slugs.length || slugs.some(s => !s || s === 'index')) throw new Error('ページ名が重なっているか、空です');

    names.forEach((n, i) => {
        const d = details[lang].tools[n], main = {};
        render(main, byName.get(n), d, checkedOf(lang, n));
        const more = `
        <section class="detail-card" aria-labelledby="sec-more">
            <h2 id="sec-more">${t.more}</h2>
            <ul class="more-list">
                ${names.filter(m => m !== n).map(m => `<li><a href="${pageSlug(m)}.html">${esc(nameOf(m))}</a></li>`).join('\n                ')}
            </ul>
            <p><a href="./">${t.list}</a></p>
        </section>`;
        out.set(slugs[i] + '.html', page(lang, slugs[i] + '.html', {
            title: ctx.document.title, desc: cut(t.desc(nameOf(n), d.summary), lang === 'ja' ? 120 : 160), body: main.innerHTML + more, esc
        }));
        urls.push({ loc: SITE + t.dir + slugs[i] + '.html', date: checkedOf(lang, n) });
    });

    const hub = t.hubTitle(names.length);
    out.set('index.html', page(lang, '', {
        title: `${hub}｜${t.site}`.replace('｜', lang === 'en' ? ' | ' : '｜'), desc: t.hubLead, esc,
        body: `
        <header class="detail-hero"><h1>${hub}</h1><p class="detail-summary">${t.hubLead}</p></header>
        <section class="detail-card">
            ${names.map(n => `<h2><a href="${pageSlug(n)}.html">${byName.get(n).rank ? t.rank(byName.get(n).rank) : ''}${esc(nameOf(n))}</a></h2>
            <p>${esc(details[lang].tools[n].summary)}</p>`).join('\n            ')}
        </section>`
    }));
    urls.push({ loc: SITE + t.dir, date: names.map(n => checkedOf(lang, n)).sort().pop() });

    const dir = join(ROOT, t.dir);
    mkdirSync(dir, { recursive: true });
    // 名前が変わったAIなどの古いページを消す（このスクリプトが作ったものだけ）
    for (const f of readdirSync(dir)) {
        if (f.endsWith('.html') && !out.has(f) && readFileSync(join(dir, f), 'utf8').includes('scripts/build_pages.mjs')) unlinkSync(join(dir, f));
    }
    for (const [f, html] of out) writeFileSync(join(dir, f), html);
}

writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u.loc}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(u.date) ? `<lastmod>${u.date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
console.log(`✅ ${names.length}件 × 2言語のページと一覧、sitemap.xml（${urls.length}件）を作りました`);
