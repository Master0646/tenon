// 审查台与审查页的样式（设计稿：docs/design-preview/redesign.html）：灰色底、左侧栏、白色圆角主面板。
// 离线页（tenon render）和已归档页也用 paperStyle。只用本机字体：页面完全离线，不加载外部字体

/** 顶栏：标志、面包屑（crumbs）和右侧状态区（end）。有侧栏时标志由侧栏显示，顶栏里的标志只在窄窗口出现 */
const mark = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22"><rect width="22" height="22" rx="6" fill="#18181b"/><path fill="#fff" d="M5 8.2 11 4.8l6 3.4-6 3.4ZM5 9.6l5.3 3v5.6L5 15.2Z"/><path fill="#f87171" d="m11.7 12.6 5.3-3v2.8l-2.6 1.5v2.4l-2.7 1.9z"/></svg><b>Tenon</b>';
export const masthead = (token: string, crumbs = '', end = '') => `<div class="df-mast"><a class="df-brand" href="/${encodeURIComponent(token)}/" aria-label="Tenon 首页">${mark}</a>${crumbs}<div class="df-mast-end">${end}</div></div>`;

/** 侧栏里的标志：与顶栏同一个 df-brand，便于测试与链接一致 */
export const sideBrand = (token: string) => `<a class="df-brand" href="/${encodeURIComponent(token)}/" aria-label="Tenon 首页">${mark}<span class="df-chip">审查台</span></a>`;

/** 折叠面板（A–E）：渲染器注入的折叠样式之后再注入这段，改成卡片式折叠行。变更页、已归档页、离线页共用 */
export const foldStyle = `
.am-panel:has(>.am-panel-head[role=button]){padding:0 14px;border:1px solid var(--c-line);border-radius:var(--r-card)}
.am-doc-body>.am-panel:has(>.am-panel-head[role=button])+.am-panel:has(>.am-panel-head[role=button]){margin-top:10px}
.am-panel-head[role=button]{min-height:48px}
html[data-theme] .am-panel-head[role=button] h2{font-size:15px}
.am-panel-head[role=button]:hover h2{color:var(--c-tx-2)}
.am-panel-head[role=button]::after{font:500 12.5px/1 var(--sans);color:var(--c-tx-3)}
.am-panel-head[role=button]::before{width:6px;height:6px;border-color:var(--c-tx-3)}
.am-panel:has(>.am-panel-head[role=button])>.am-panel-body{padding:0 0 16px}
`;

/** 离线审查页（tenon render）的顶栏：只有标志和页面名，没有链接；渲染器的「批注」按钮放进顶栏右侧 */
export const offlineBar = `<style>
.df-offline{position:fixed;inset:0 0 auto;z-index:20}
body:has(.df-offline){padding-top:var(--bar-h)}
html:has(.df-offline){scroll-padding-top:calc(var(--bar-h) + 16px)}
html[data-theme] .am-toolbar{top:10px;right:16px;z-index:30}
html[data-theme] .am-toolbar .am-btn--reply{min-height:32px;padding:0 12px;border:1px solid var(--c-line);border-radius:9px;background:#fff;color:var(--c-tx);font:500 13px/1 var(--sans)}
html[data-theme] .am-toolbar .am-btn--reply:hover{background:var(--c-soft)}
.df-offline .df-mast{background:#fff}
</style><style>${foldStyle}</style><header class="df-offline"><div class="df-mast"><span class="df-brand">${mark}</span><span class="df-crumbs"><span>离线审查页</span></span></div></header>`;

/** 「‸」记号：标出轮到人处理的地方 */
export const caret = '<svg class="df-caret" aria-hidden="true" viewBox="0 0 12 12" width="12" height="12"><path d="M1.5 10.5 6 2.5l4.5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

/** 令牌、字体、浏览器原生部件，以及 am 渲染器的变量与正文版式。所有页面共用 */
export const paperStyle = `
:root{color-scheme:light;--c-bg:#f4f4f3;--c-panel:#fff;--c-soft:#f5f5f4;--c-soft-2:#ededeb;--c-line:#e7e6e3;--c-line-2:#d6d5d1;--c-tx:#18181b;--c-tx-2:#52525b;--c-tx-3:#7c7c85;--c-amber:#b45309;--c-amber-bg:#fef3c7;--c-blue:#1d4ed8;--c-blue-bg:#dbeafe;--c-green:#15803d;--c-green-bg:#dcfce7;--c-red:#b91c1c;--c-red-bg:#fee2e2;--c-gray-bg:#f0f0ef;--sans:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--r-chip:6px;--r-ctl:9px;--r-card:14px;--sh-sm:0 1px 2px rgb(0 0 0/.04);--sh-md:0 1px 2px rgb(0 0 0/.04),0 4px 16px -4px rgb(0 0 0/.08);--bar-h:52px;--nav-h:44px;--side-w:240px;scrollbar-color:#c9c8c3 transparent}
html[data-theme][data-mode]{color-scheme:light;--bg:#f4f4f3;--paper:#fff;--ink:#18181b;--ink-2:#52525b;--ink-3:#7c7c85;--line:#e7e6e3;--line-2:#ededeb;--fill:#f5f5f4;--accent:#18181b;--accent-bg:#f5f5f4;--ok:#15803d;--ok-bg:#dcfce7;--err:#b91c1c;--err-bg:#fee2e2;--warn:#b45309;--warn-bg:#fef3c7;--head-bg:#fff;--head-fg:#18181b;--font-sans:var(--sans);--font-mono:var(--mono);--font-serif:var(--sans);--radius:9px;--shadow:none;--am-fs-lead:15px;--am-fs-body:15px;--am-fs-text:14px;--am-fs-heading:18px}
*{box-sizing:border-box}
::selection{background:#fde68a;color:#18181b}
:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--c-bg);color:var(--c-tx);font:14px/1.55 var(--sans);-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit}
code,kbd{font-family:var(--mono)}
kbd{display:inline-block;padding:3px 5px;border-radius:5px;background:var(--c-soft-2);color:var(--c-tx-3);font:500 10.5px/1 var(--sans)}
.df-caret{flex:none;color:var(--c-amber)}
/* 顶栏：白色、吸顶，面包屑在左，状态在右 */
.df-mast{display:flex;align-items:center;gap:14px;height:var(--bar-h);padding:0 20px;background:rgb(255 255 255/.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--c-line);color:var(--c-tx);font:13px/1.4 var(--sans)}
.df-brand{display:flex;align-items:center;gap:8px;min-height:36px;color:var(--c-tx);text-decoration:none;border-radius:8px}
.df-brand b{font:600 15px/1 var(--sans)}
.df-chip{margin-left:auto;padding:2px 8px;border-radius:999px;background:var(--c-gray-bg);color:var(--c-tx-2);font:500 11px/1.5 var(--sans)}
.df-app .df-mast .df-brand{display:none}
.df-crumbs{display:flex;align-items:center;gap:6px;min-width:0;color:var(--c-tx-3);white-space:nowrap}
.df-crumbs a{color:var(--c-tx-3);text-decoration:none}
.df-crumbs a:hover{color:var(--c-tx)}
.df-crumbs>span[aria-hidden]{color:var(--c-line-2)}
.df-crumbs>span:last-child{overflow:hidden;text-overflow:ellipsis;color:var(--c-tx);font-weight:500}
.df-mast-end{display:flex;align-items:center;gap:8px;margin-left:auto;flex:none}
.df-wait{display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 10px;border:1px solid var(--c-line);border-radius:999px;color:var(--c-tx-3);font-size:12.5px}
.df-wait::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--c-line-2)}
.df-wait[data-on]{color:var(--c-tx-2)}
.df-wait[data-on]::before{background:#22c55e;box-shadow:0 0 0 3px rgb(34 197 94/.18)}
/* 有新进展：右下角深色提示 */
.df-new{position:fixed;z-index:60;right:24px;bottom:24px;border:0;border-radius:12px;background:var(--c-tx);color:#fff;padding:10px 16px;font:500 13.5px/1.4 var(--sans);box-shadow:0 8px 30px -6px rgb(0 0 0/.35);cursor:pointer}
.df-new:hover{background:#000}
/* 外框：左侧栏 + 白色圆角主面板 */
.df-app{display:grid;grid-template-columns:var(--side-w) minmax(0,1fr);min-height:100vh}
.df-side{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:2px;padding:12px 10px;overflow:auto;font-size:13.5px}
.df-side .df-brand{padding:4px 8px 12px}
.df-side-h{margin:0;padding:14px 8px 4px;font-size:12px;color:var(--c-tx-3)}
.df-nav{display:flex;align-items:center;gap:8px;min-height:30px;padding:0 8px;border-radius:8px;color:var(--c-tx-2);text-decoration:none}
.df-nav:hover{background:rgb(0 0 0/.04)}
.df-nav[aria-current]{background:var(--c-panel);color:var(--c-tx);font-weight:500;box-shadow:var(--sh-sm)}
.df-nav.df-sub{padding-left:34px}
.df-nav span:first-of-type{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.df-nav small{margin-left:auto;font:12px/1 var(--sans);color:var(--c-tx-3);font-variant-numeric:tabular-nums}
.df-nav small[data-hot]{min-width:18px;padding:3px 5px;border-radius:999px;background:var(--c-amber-bg);color:var(--c-amber);font-weight:600;font-size:11px;text-align:center}
.df-pav{flex:none;width:18px;height:18px;border-radius:5px;display:grid;place-items:center;font:600 10.5px/1 var(--sans)}
.df-side-foot{margin-top:auto;padding:10px 8px 2px;border-top:1px solid var(--c-line);font-size:12px;color:var(--c-tx-3)}
.df-main{min-width:0;margin:8px 8px 8px 0;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-card);box-shadow:var(--sh-sm)}
.df-main>.df-bar,.df-main>header:first-child{border-radius:var(--r-card) var(--r-card) 0 0;overflow:hidden}
/* 通用部件 */
.df-badge{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;background:var(--c-gray-bg);color:var(--c-tx-2);font:500 12px/1 var(--sans);white-space:nowrap}
.df-badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.df-badge[data-tone=amber]{background:var(--c-amber-bg);color:var(--c-amber)}
.df-badge[data-tone=blue]{background:var(--c-blue-bg);color:var(--c-blue)}
.df-badge[data-tone=green]{background:var(--c-green-bg);color:var(--c-green)}
.df-badge[data-tone=red]{background:var(--c-red-bg);color:var(--c-red)}
.df-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:32px;padding:0 12px;border:1px solid var(--c-line);border-radius:var(--r-ctl);background:var(--c-panel);color:var(--c-tx);font:500 13px/1 var(--sans);text-decoration:none;white-space:nowrap;cursor:pointer}
.df-btn:hover{background:var(--c-soft)}
.df-btn[data-primary]{border-color:var(--c-tx);background:var(--c-tx);color:#fff}
.df-btn[data-primary]:hover{background:#000}
.df-btn[data-primary] kbd{background:rgb(255 255 255/.16);color:rgb(255 255 255/.8)}
.df-btn[data-ghost]{border-color:transparent;background:none;color:var(--c-tx-2)}
.df-btn[data-ghost]:hover{background:var(--c-soft);color:var(--c-tx)}
.df-btn:disabled{opacity:.55;cursor:progress}
/* am 渲染器：正文 */
html[data-theme] body{background:var(--c-bg);color:var(--c-tx)}
.am-colophon,.am-sub{display:none}
.am-doc{width:min(860px,calc(100% - 32px));max-width:none;margin:24px auto 64px;padding:40px 48px 56px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:var(--r-card);box-shadow:var(--sh-sm)}
.am-head{margin:0 0 24px;padding:0}
html[data-theme] .am-head h1{font:600 clamp(22px,2.4vw,28px)/1.3 var(--sans);letter-spacing:-.01em;text-wrap:balance;overflow-wrap:anywhere}
.am-panel{position:relative;overflow:visible;background:transparent;border:0;border-radius:0;box-shadow:none}
.am-doc-body>.am-panel+.am-panel{margin-top:32px}
.am-panel-head{align-items:center;gap:10px;min-height:0;padding:0;border:0}
.df-noid{display:none!important}
.am-panel-id{position:static;display:grid;place-items:center;flex:none;width:22px;height:22px;min-width:0;padding:0;border-radius:6px;background:var(--c-soft-2);color:var(--c-tx-2);font:600 11.5px/1 var(--sans)}
html[data-theme] .am-panel-head h2{display:block;padding:0;font:600 18px/1.4 var(--sans);overflow-wrap:anywhere}
.am-panel-head h2 small{margin-left:8px;font:400 12.5px/1.4 var(--sans);color:var(--c-tx-3)}
.am-panel-body{padding:12px 0 0}
html[data-theme] .am-md p,html[data-theme] .am-md li{font:15px/1.75 var(--sans);color:#27272a}
.am-md p{margin:0 0 12px}
.am-md li+li{margin-top:4px}
.am-md li::marker{color:var(--c-tx-3)}
html[data-theme] .am-md h3,html[data-theme] .am-md h4{margin:20px 0 8px;font:600 14px/1.5 var(--sans);color:var(--c-tx)}
.am-md>h3:first-child{margin-top:0}
.am-md a{color:var(--c-blue);text-underline-offset:3px}
.am-md strong{font-weight:600}
.am-md :not(pre)>code{padding:1px 6px;border-radius:5px;background:var(--c-soft);border:1px solid var(--c-line);font:.84em/1.5 var(--mono);color:var(--c-tx-2);overflow-wrap:anywhere}
.am-md pre{border:1px solid var(--c-line);border-radius:10px;background:var(--c-soft);font:12.5px/1.65 var(--mono)}
.am-md .am-table-wrap{border:1px solid var(--c-line);border-radius:var(--r-card);overflow:auto}
html[data-theme] .am-md table{width:100%;border-collapse:separate;border-spacing:0;font:13.5px/1.55 var(--sans);font-variant-numeric:tabular-nums}
.am-md th{padding:10px 14px;border-bottom:1px solid var(--c-line);background:var(--c-soft);font:500 12.5px/1.4 var(--sans);color:var(--c-tx-3);text-align:start}
.am-md td{padding:11px 14px;border-bottom:1px solid var(--c-line);vertical-align:top}
.am-md tr:last-child td{border-bottom:0}
.am-md td code{font-size:12px}
.am-md td[data-ev]{white-space:nowrap}
.am-md td[data-ev]::before{content:"";display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;background:currentColor;vertical-align:2px}
.am-md td[data-ev=valid]{color:var(--c-green)}
.am-md td[data-ev=missing],.am-md td[data-ev=invalid]{color:var(--c-red)}
.am-md td[data-ev=stale]{color:var(--c-amber)}
html[data-theme] .am-callout{padding:4px 14px 12px;border:1px solid var(--c-line);border-left:3px solid var(--c-line-2);border-radius:12px;background:var(--c-panel);font-family:var(--sans)}
html[data-theme] .am-callout--ok{border-left-color:#86efac}
html[data-theme] .am-callout--warn{border-left-color:#fcd34d}
html[data-theme] .am-callout--err{border-left-color:#fca5a5}
.am-ask{margin:0;padding:10px 0 4px;border:0;border-top:1px solid var(--c-line);border-radius:0;background:transparent}
.am-ask-q{margin-bottom:6px;font:600 13.5px/1.5 var(--sans);color:var(--c-tx)}
.am-ask-opt{grid-template-columns:16px minmax(0,1fr);align-items:start;column-gap:9px;margin:2px 0 0;padding:7px 8px;border:0;border-radius:var(--r-ctl);background:transparent;font:13.5px/1.5 var(--sans);transition:background-color .15s}
.am-ask-opt:hover{background:var(--c-soft)}
.am-ask-opt:has(:checked){background:var(--c-soft);font-weight:600}
.am-ask-opt input{top:2px;width:15px;height:15px;accent-color:var(--c-tx)}
.am-ask-body{display:flex;align-items:baseline;justify-content:space-between;gap:4px 10px;flex-wrap:wrap}
.am-ask-tag{padding:0 7px;border:1px solid var(--c-line);border-radius:999px;color:var(--c-tx-3);font:500 11px/18px var(--sans)}
/* 进度：方案 · 批准 · 实现 · 验证与证据 · 归档 */
.df-stages{margin:20px 0 0;padding:14px 16px 12px;border:1px solid var(--c-line);border-radius:var(--r-card);overflow:visible}
.df-stages table{width:100%;table-layout:fixed;border-collapse:collapse}
.df-stages th,.df-stages td{padding:0 8px 0 0;border:0;background:none;font:12.5px/1.45 var(--sans);color:var(--c-tx-3);text-align:start;vertical-align:top}
.df-stages th{position:relative;padding-top:28px;font-weight:400}
.df-stages th::before{content:"";position:absolute;left:24px;right:6px;top:9px;height:2px;border-radius:2px;background:var(--c-soft-2)}
.df-stages th:last-child::before{display:none}
.df-stages th::after{content:"";position:absolute;left:0;top:0;width:20px;height:20px;box-sizing:border-box;border:2px solid var(--c-line-2);border-radius:50%;background:var(--c-panel)}
.df-stages th[data-done]{color:var(--c-tx-2)}
.df-stages th[data-done]::after{border-color:var(--c-tx);background:var(--c-tx) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/12px no-repeat}
.df-stages th[data-done]::before{background:var(--c-tx)}
.df-stages th:has(strong){color:var(--c-tx);font-weight:500}
.df-stages th:has(strong)::after{border-color:var(--c-tx);background:radial-gradient(circle,var(--c-tx) 3.5px,var(--c-panel) 4px);box-shadow:0 0 0 4px rgb(24 24 27/.08)}
.df-stages td strong{color:var(--c-blue);font-weight:500;font-size:12px}
.df-stages[data-human] th:has(strong)::after{border-color:var(--c-amber);background:radial-gradient(circle,var(--c-amber) 3.5px,var(--c-panel) 4px);box-shadow:0 0 0 4px var(--c-amber-bg)}
.df-stages[data-human] td strong{color:var(--c-amber)}
@media(max-width:760px){.am-doc{width:auto;margin:0;padding:24px 18px 44px;border:0;border-radius:0;box-shadow:none}
.am-toc{display:none!important}
.df-stages th,.df-stages td{font-size:12px}
.df-stages th{padding-right:4px;white-space:nowrap}
.df-stages .df-long{display:none}
.df-stages td{display:none}}
@media print{body,html[data-theme] body{background:#fff}
.am-doc{margin:0;padding:0;border:0;box-shadow:none}}
`;

/** 首页、全部项目、错误页：外框里的列表页面 */
export const overviewStyle = `
a{color:inherit}
.df-bar{position:sticky;top:0;z-index:20}
main.df-index{width:min(1000px,100%);margin:0 auto;padding:36px 40px 72px}
.df-kicker{margin:0 0 6px;font:500 12.5px/1.4 var(--sans);color:var(--c-tx-3)}
.df-index h1{margin:0;font:600 clamp(24px,2.8vw,28px)/1.3 var(--sans);letter-spacing:-.01em;text-wrap:balance}
.df-index h1 em{font-style:normal;color:var(--c-amber)}
.lead{margin:8px 0 0;color:var(--c-tx-2);font-size:14.5px}
.df-index h2{display:flex;align-items:center;gap:8px;margin:36px 0 12px;font:600 15px/1.4 var(--sans)}
.df-index h2 small{padding:1px 8px;border-radius:999px;background:var(--c-soft);font:500 12px/1.5 var(--sans);color:var(--c-tx-3)}
.df-slip{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 24px;align-items:center;margin-top:10px;padding:16px 16px 16px 18px;border:1px solid var(--c-line);border-radius:var(--r-card);background:var(--c-panel);box-shadow:var(--sh-sm);transition:border-color .15s,box-shadow .15s}
.df-slip:hover{border-color:var(--c-line-2);box-shadow:var(--sh-md)}
.df-slip-title{font:600 15px/1.45 var(--sans);color:var(--c-tx);text-decoration:none;overflow-wrap:anywhere}
.df-slip-title:hover,tbody tr:hover .id{text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--c-line-2)}
.df-slip-node{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:8px 0 0;color:var(--c-tx-2);font-size:13px}
.df-slip-node b{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;background:var(--c-amber-bg);color:var(--c-amber);font-weight:500;font-size:12px}
.df-slip-node b::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.change-id{display:block;margin-top:2px;font:12px/1.5 var(--mono);color:var(--c-tx-3);overflow-wrap:anywhere}
.review-link{display:inline-flex;align-items:center;gap:7px;min-height:32px;padding:0 12px;border-radius:var(--r-ctl);background:var(--c-tx);color:#fff;font:500 13px/1 var(--sans);text-decoration:none;white-space:nowrap}
.review-link:hover{background:#000}
.review-link svg{transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.review-link:hover svg{transform:translateX(2px)}
.df-card{border:1px solid var(--c-line);border-radius:var(--r-card);background:var(--c-panel);box-shadow:var(--sh-sm);overflow:hidden}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums;font-size:13.5px}
th,td{padding:12px 14px;text-align:start;vertical-align:top}
th{padding-block:10px;border-bottom:1px solid var(--c-line);background:var(--c-soft);color:var(--c-tx-3);font:500 12.5px/1.4 var(--sans)}
td{border-bottom:1px solid var(--c-line);overflow-wrap:anywhere}
tbody tr:last-child td{border-bottom:0}
th:last-child,td:last-child{text-align:end}
tbody tr{position:relative}
tbody tr:hover td{background:#fafaf9}
.active th:first-child{width:44%}
.active th:nth-child(2){width:28%}
.id{font:500 14px/1.5 var(--sans);color:var(--c-tx);text-decoration:none}
.id::after{content:"";position:absolute;inset:0}
.id:focus-visible{outline:0}
tbody tr:has(.id:focus-visible){outline:2px solid #2563eb;outline-offset:-2px}
.node{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;background:var(--c-blue-bg);color:var(--c-blue);font-weight:500;font-size:12px}
.node::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}
@media(prefers-reduced-motion:no-preference){.node::before{animation:df-blink 1.4s infinite}}
@keyframes df-blink{50%{opacity:.3}}
.node[data-human]{background:var(--c-amber-bg);color:var(--c-amber)}
.reason{display:block;margin-top:4px;font-size:12.5px;color:var(--c-tx-3)}
.reason[data-bad]{margin-top:0;color:var(--c-red)}
.num{font:13px/1.5 var(--sans);color:var(--c-tx-2)}
.ticks{display:flex;gap:3px;margin-top:8px}
.ticks i{width:10px;height:4px;border-radius:2px;background:var(--c-soft-2)}
.ticks i[data-on]{background:var(--c-tx)}
td:last-child .ticks{justify-content:flex-end}
.stale{display:block;color:var(--c-amber);font:12px/1.5 var(--sans)}
.arch th:last-child{width:22%}
.df-proj td:first-child{display:flex;align-items:center;gap:12px}
.df-proj .df-pav{width:32px;height:32px;border-radius:9px;font-size:13px}
details.df-archived>summary{list-style:none;cursor:pointer;border-radius:8px}
details.df-archived>summary::-webkit-details-marker{display:none}
details.df-archived>summary h2{pointer-events:none}
details.df-archived>summary h2::after{content:"";width:7px;height:7px;margin-left:2px;border:solid var(--c-tx-3);border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);transition:transform .2s}
details.df-archived[open]>summary h2::after{transform:rotate(45deg)}
details.df-archived>summary:focus-visible{outline:2px solid #2563eb;outline-offset:4px}
.empty{margin:0;padding:36px 20px;border:1px dashed var(--c-line-2);border-radius:var(--r-card);text-align:center;color:var(--c-tx-3)}
pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0 16px;padding:10px 12px;border-radius:10px;background:var(--c-soft);font:12.5px/1.6 var(--mono);color:var(--c-tx-2)}
.df-error{max-width:720px}
p.df-error{margin:0 0 20px;padding:12px 14px;border:1px solid #fde68a;border-radius:12px;background:#fffbeb;color:#78350f;font-size:13.5px}
div.df-error p a{color:var(--c-tx-2);text-decoration:none}
div.df-error h1{font-size:20px}
@media(max-width:760px){main.df-index{padding:24px 18px 44px}
.df-slip{grid-template-columns:1fr;padding:14px}
.review-link{justify-self:stretch;justify-content:center;min-height:40px}
table,tbody{display:block}
thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
tbody tr{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding:12px 14px;border-bottom:1px solid var(--c-line)}
td{padding:0;border:0}
td:first-child,.active td:nth-child(2){grid-column:1/-1}
td:last-child{text-align:end}
.active td:nth-child(3){text-align:start}
.ticks,td:last-child .ticks{justify-content:flex-start}}
@media(prefers-reduced-motion:reduce){.review-link svg,.df-slip,details.df-archived>summary h2::after{transition:none}}
`;

/** 已归档的只读页：外框 + 只读提示，正文同变更页 */
export const archivedStyle = `
.am-toolbar,.am-toc,.am-comment,.am-comment-btn,.am-reply,.am-reply-bar,.am-remark-pop,.am-remark-hover{display:none!important}
.df-bar{position:sticky;top:0;z-index:20}
.df-main>.am-doc{width:auto;max-width:860px;margin:0 auto;padding:32px 44px 64px;border:0;border-radius:0;box-shadow:none}
.df-ro-note{display:flex;align-items:center;gap:8px;margin:16px 0 0;padding:10px 14px;border-radius:12px;background:var(--c-soft);color:var(--c-tx-2);font-size:13px}
`;

/** 外框的共同版式：窄窗口隐藏侧栏，顶栏里露出标志 */
export const shellStyle = `
@media(max-width:1099px){.df-app{display:block}.df-side{display:none}
.df-main{margin:0;border:0;border-radius:0;box-shadow:none}
.df-main>.df-bar,.df-main>header:first-child{border-radius:0}
.df-app .df-mast .df-brand{display:flex}}
@media print{.df-side{display:none}.df-app{display:block}.df-main{margin:0;border:0}}
`;

/** 审查台里的变更页：正文 + 页边对话栏（对话、批准卡或归档卡、状态行、输入框）；窄窗口排成一列，「去批准」吸在底部 */
export const workbenchStyle = `
html{scroll-padding-top:calc(var(--bar-h) + var(--nav-h) + 20px)}
.am-toolbar,.am-toc,.am-comment,.am-comment-btn,.am-reply,.am-reply-bar,.am-remark-pop,.am-remark-hover{display:none!important}
.df-bar{position:sticky;top:0;z-index:50}
.df-desk{display:grid;grid-template-columns:minmax(0,1fr) 392px;align-items:start}
.df-desk>.am-doc{width:auto;min-width:0;max-width:none;margin:0;padding:32px 44px 80px;border:0;border-radius:0;box-shadow:none}
.df-desk>.am-doc>*{max-width:760px;margin-inline:auto}
.df-moved{display:none!important}
.df-headmeta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:10px;font-size:13px;color:var(--c-tx-2)}
.df-headmeta code{font:12px/1.5 var(--mono);color:var(--c-tx-3);overflow-wrap:anywhere}
.df-headmeta b{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;background:var(--c-blue-bg);color:var(--c-blue);font-weight:500;font-size:12px}
.df-headmeta b::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.df-headmeta b[data-human]{background:var(--c-amber-bg);color:var(--c-amber)}
.df-toc{position:sticky;top:var(--bar-h);z-index:20;display:flex;gap:2px;height:var(--nav-h);margin:24px auto 8px;padding:0;background:var(--c-panel);border-bottom:1px solid var(--c-line);overflow-x:auto;scrollbar-width:none}
.df-toc::-webkit-scrollbar{display:none}
.df-toc a{position:relative;display:flex;align-items:center;gap:6px;padding:0 10px;color:var(--c-tx-3);font:13.5px/1 var(--sans);text-decoration:none;white-space:nowrap}
.df-toc a:hover{color:var(--c-tx)}
.df-toc a[aria-current=true]{color:var(--c-tx);font-weight:500}
.df-toc a[aria-current=true]::before{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--c-tx)}
.df-toc a small{font:11.5px/1 var(--sans);color:var(--c-tx-3)}
.df-toc a[data-same]::after{content:"";width:5px;height:5px;border-radius:50%;background:var(--c-green)}
/* 对话栏 */
.df-margin{position:sticky;top:var(--bar-h);display:flex;flex-direction:column;height:calc(100dvh - var(--bar-h) - 9px);border-left:1px solid var(--c-line);background:#fcfcfb;border-radius:0 0 var(--r-card) 0;font:14px/1.55 var(--sans)}
.df-chat-head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:10px 16px;border-bottom:1px solid var(--c-line)}
.df-chat-head h2{margin:0;font:600 14px/1.4 var(--sans)}
.df-chat-head .df-approval-history{margin-left:auto;font-size:12.5px}
.df-chat-head .df-approval-history[open]{flex-basis:100%;margin-left:0;max-height:40vh;overflow:auto}
.df-thread{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;margin:0;padding:16px;overflow:auto;list-style:none;overscroll-behavior:contain}
.df-thread>li{display:flex;flex-direction:column;gap:3px;flex-shrink:0;font-size:13.5px}
.df-who,.df-receipt{margin:0;font-size:11.5px;color:var(--c-tx-3)}
.df-who time,.df-event time{font:11.5px/1.5 var(--sans);font-variant-numeric:tabular-nums}
.df-bub{padding:9px 12px;border:1px solid var(--c-line);border-radius:14px 14px 4px 14px;background:var(--c-panel);box-shadow:var(--sh-sm);overflow-wrap:anywhere}
.df-bub+.df-bub{margin-top:4px}
.df-bub p{margin:0;white-space:pre-wrap}
.df-bub blockquote{margin:0 0 6px;padding:5px 9px;border-left:2px solid var(--c-line-2);border-radius:7px;background:var(--c-soft);font-size:12.5px;color:var(--c-tx-2)}
.df-bub blockquote small{display:block;font-size:11px;color:var(--c-tx-3)}
.df-msg-me{align-self:flex-end;align-items:flex-end;max-width:88%}
.df-receipt[data-read]{color:var(--c-green)}
.df-receipt[data-read]::before{content:"✓ "}
.df-thread>.df-event{flex-direction:row;align-items:center;gap:8px;margin-left:32px;font-size:12.5px;color:var(--c-tx-2)}
.df-event::before{content:"";flex:none;width:16px;height:16px;border-radius:50%;background:var(--c-soft-2) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M6 5l4 3-4 3z' fill='%2352525b'/%3E%3C/svg%3E") center/12px no-repeat}
.df-event[data-ok]::before{background:var(--c-green-bg) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4.5 8.5l2.2 2.2L11.5 6' fill='none' stroke='%2315803d' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/12px no-repeat}
.df-event[data-bad]::before{background:var(--c-red-bg)}
.df-event time{order:2;margin-left:auto;color:var(--c-tx-3)}
/* Agent 的一句话：头像 + 灰色胶囊。文字按状态生成，不是 Agent 的回复 */
.df-agent{display:flex;gap:8px;align-items:flex-start}
.df-av{flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--c-tx);color:#fff;font-size:12px}
.df-pill{margin:0;padding:7px 12px;border-radius:12px;background:var(--c-soft-2);line-height:1.55}
/* 批准卡 / 归档卡 / 已批准的一行 */
.df-acard{margin-left:32px;border:1px solid var(--c-line);border-radius:var(--r-card);background:var(--c-panel);box-shadow:var(--sh-md);overflow:hidden}
.df-acard-h{display:flex;gap:10px;align-items:flex-start;padding:12px 12px 10px}
.df-tile{flex:none;display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--c-line);border-radius:9px;color:var(--c-tx-2)}
.df-acard-h>div{flex:1;min-width:0}
.df-acard-h b{display:block;font-weight:600;font-size:13.5px;line-height:1.4}
.df-acard-h small{display:block;color:var(--c-tx-3);font-size:12px;overflow-wrap:anywhere}
.df-kv{display:grid;grid-template-columns:56px minmax(0,1fr);gap:3px 10px;margin:0 12px;padding:8px 0;border-top:1px solid var(--c-line);font-size:12.5px}
.df-kv dt{color:var(--c-tx-3)}.df-kv dd{margin:0;overflow-wrap:anywhere}
.df-kv code{font:12px/1.5 var(--mono);color:var(--c-tx-2)}
.df-acard .df-decision{margin:0 12px;padding:0}
.df-decision:not(:has(fieldset)){display:none}
.df-decision>h3{display:none}
.df-acard p.df-note-line{margin:0 12px;padding:8px 0;border-top:1px solid var(--c-line);font-size:13px;color:var(--c-tx-2)}
.df-acard .df-msg{margin:8px 12px 0}
.df-tray{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:8px;padding:10px 12px;background:var(--c-soft);border-top:1px solid var(--c-line)}
.df-tray .df-btn{min-height:28px;padding:0 10px;font-size:12.5px}
.df-tray .df-btn[data-primary]{padding:0 8px 0 12px}
.df-acard[data-resolved]{background:var(--c-soft);box-shadow:none}
.df-acard[data-resolved] .df-acard-h{padding-bottom:6px}
.df-picks{margin:0 12px 10px;padding-top:8px;border-top:1px solid var(--c-line);font-size:12.5px;color:var(--c-tx-2)}
.df-picks ul{display:grid;gap:3px;margin:0;padding:0;list-style:none}
.df-picks b{color:var(--c-tx);font-weight:500}
.df-picks small{display:block;color:var(--c-tx-3)}
.df-picks p{margin:0}
.df-ask-warn{display:grid;gap:8px;margin:8px 12px 0;padding:10px 12px;border-radius:10px;background:var(--c-amber-bg);color:#78350f;font-size:12.5px}
.df-ask-warn[hidden]{display:none}
.df-ask-warn p{margin:0}
.df-ask-warn p b{font-weight:600}
.df-ask-warn button{justify-self:start;min-height:28px;padding:0 10px;border:1px solid #f59e0b;border-radius:8px;background:#fff;color:#78350f;font:500 12.5px/1 var(--sans);cursor:pointer}
.df-ask-last{margin-left:.6em;font:500 11px/1.5 var(--sans);color:var(--c-tx-3)}
.df-ask-why{display:grid;gap:4px;margin:4px 0 4px 25px;font-size:12px;color:var(--c-tx-3)}
.df-ask-why[hidden]{display:none}
.df-ask-why input{width:100%;padding:5px 8px;border:1px solid var(--c-line);border-radius:8px;background:#fff;font:12.5px/1.5 var(--sans);color:var(--c-tx)}
.df-ask-why input:focus-visible{outline:2px solid var(--c-tx);outline-offset:-1px}
.df-ask-edit{display:none}
.df-acard .am-ask:first-child{border-top:1px solid var(--c-line)}
/* 状态行：对话最后一条。Agent 在做时转圈，轮到人时琥珀色静止 */
.df-thread>.df-state{display:block;align-self:flex-start;min-height:28px;margin-left:32px;padding:4px 11px 4px 28px;position:relative;border:1px solid var(--c-line);border-radius:14px;background:var(--c-panel);font-size:12.5px;color:var(--c-tx-2)}
.df-state::before{content:"";position:absolute;left:9px;top:8px;width:12px;height:12px;border-radius:50%;border:2px solid var(--c-line-2);border-top-color:var(--c-tx)}
@media(prefers-reduced-motion:no-preference){.df-state:not([data-human])::before{animation:df-spin .9s linear infinite}}
@keyframes df-spin{to{transform:rotate(360deg)}}
.df-state[data-human]{border-color:#fde68a;background:#fffbeb;color:#78350f}
.df-state[data-human]::before{border-color:var(--c-amber-bg);border-top-color:var(--c-amber)}
.df-state b{display:inline-flex;align-items:center;gap:3px;font-weight:600}
/* 输入区：没发送的引用批注 + 输入框 */
.df-dock{flex:none;padding:10px 12px 12px;border-top:1px solid var(--c-line)}
.df-dock>.df-msg{margin:0 0 8px}
.df-notes h2{display:none}
.df-notes ol{display:grid;gap:6px;max-height:30vh;margin:0 0 8px;padding:0;overflow:auto;list-style:none}
.df-notes ol:empty{display:none}
.df-notes li{position:relative;padding:5px 28px 5px 9px;border:1px solid var(--c-line);border-radius:8px;background:var(--c-panel);font-size:12px;cursor:pointer;transition:border-color .15s}
.df-notes li:hover,.df-notes li:focus-visible,.df-notes li[data-on]{border-color:var(--c-line-2);background:#fffbeb;outline:0}
.df-notes li small{margin-right:6px;font-weight:500;color:var(--c-tx-3)}
.df-notes li q{quotes:none;color:var(--c-tx-2)}
.df-notes li q,.df-notes li p{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow-wrap:anywhere}
.df-notes li small+q{display:inline}
.df-notes li p{margin:2px 0 0;color:var(--c-tx)}
.df-notes li button{position:absolute;top:4px;right:4px;width:20px;height:20px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--c-tx-3);font-size:0;cursor:pointer}
.df-notes li button::before{content:"×";font-size:14px;line-height:20px}
.df-notes li button:hover{background:var(--c-soft-2);color:var(--c-tx)}
.df-say{display:grid;border:1px solid var(--c-line);border-radius:var(--r-card);background:var(--c-panel);box-shadow:var(--sh-md)}
.df-say:focus-within{border-color:var(--c-line-2);box-shadow:0 0 0 3px rgb(24 24 27/.06),var(--sh-md)}
.df-say textarea{min-height:52px;max-height:160px;padding:10px 12px 4px;border:0;background:none;color:var(--c-tx);font:14px/1.6 var(--sans);resize:none;outline:0;field-sizing:content}
.df-say textarea::placeholder{color:var(--c-tx-3)}
.df-say .df-hint{display:flex;flex-direction:row-reverse;align-items:center;gap:8px;margin:0;padding:4px 6px 6px 12px;font-size:12px;color:var(--c-tx-3)}
.df-say button{margin-left:auto;flex:none;min-height:30px;padding:0 14px;border:0;border-radius:999px;background:var(--c-tx);color:#fff;font:500 12.5px/1 var(--sans);cursor:pointer}
.df-say button:hover{background:#000}
.df-say button:disabled{background:var(--c-soft-2);color:var(--c-tx-3);cursor:default}
.df-hint{margin:0;font-size:12.5px;color:var(--c-tx-3)}
.df-msg{margin:0;font-size:12.5px;color:var(--c-tx-2)}
.df-msg:empty{display:none}
.df-msg[data-tone=err]{color:var(--c-red)}
/* 批准记录：标题栏里的折叠 */
.df-approval-history>summary{display:flex;align-items:center;gap:6px;padding:4px 8px;border-radius:7px;cursor:pointer;list-style:none;color:var(--c-tx-2)}
.df-approval-history>summary:hover{background:var(--c-soft);color:var(--c-tx)}
.df-approval-history>summary::-webkit-details-marker{display:none}
.df-approval-history>summary::after{content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg)}
.df-approval-history[open]>summary::after{transform:translateY(1px) rotate(-135deg)}
.df-approval-history ol{display:grid;gap:10px;margin:8px 0 4px;padding:0;list-style:none}
.df-approval-history li{padding:10px 12px;border-radius:10px;background:var(--c-soft);font-size:12.5px;color:var(--c-tx-2)}
.df-approval-history time,.df-approval-history code{font:12px/1.5 var(--mono)}
.df-approval-history ul{display:grid;gap:6px;margin:8px 0 0;padding:0;list-style:none}
.df-approval-history li li{padding:0;background:none}
.df-approval-history li li b{display:block;color:var(--c-tx);font-weight:500}
.df-approval-history li li small{display:block;color:var(--c-tx-3)}
.df-approval-history p{margin:6px 0 0}
/* 窄窗口的「去批准」 */
.df-go{display:none}
/* 选中文字批注：正文标出原文，批注框是浮层 */
.df-leader{position:fixed;inset:0;z-index:45;display:none;width:100%;height:100%;pointer-events:none;overflow:visible}
.df-leader[data-on]{display:block}
.df-leader path{fill:none;stroke:var(--c-amber);stroke-width:1.5;stroke-dasharray:1}
@media(prefers-reduced-motion:no-preference){.df-leader[data-on] path{animation:df-draw .4s cubic-bezier(.16,1,.3,1)}}
@keyframes df-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.df-leader circle{fill:var(--c-amber)}
::highlight(df-marked){background-color:rgb(253 230 138/.45)}
::highlight(df-marked-on){background-color:rgb(251 191 36/.55)}
::highlight(df-quote){background-color:#fde68a;color:#18181b}
.df-note{position:fixed;inset:auto;width:min(400px,calc(100vw - 16px));max-height:calc(100dvh - 16px);margin:0;padding:14px 14px 12px;overflow:auto;border:1px solid var(--c-line);border-radius:var(--r-card);background:var(--c-panel);color:var(--c-tx);box-shadow:0 14px 40px -10px rgb(0 0 0/.3);font:14px/1.55 var(--sans)}
.df-note h2{display:flex;align-items:center;gap:6px;margin:0 0 8px;font:600 13.5px/1.4 var(--sans)}
.df-note blockquote{display:-webkit-box;margin:0 0 10px;padding:6px 10px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;border-left:2px solid var(--c-line-2);border-radius:7px;background:var(--c-soft);font-size:13px;color:var(--c-tx-2);white-space:pre-wrap;overflow-wrap:anywhere}
.df-note textarea{display:block;width:100%;min-height:64px;max-height:200px;margin:0;padding:8px 10px;border:1px solid var(--c-line);border-radius:10px;background:#fff;color:var(--c-tx);font:inherit;resize:vertical}
.df-note textarea:focus-visible{outline:0;border-color:var(--c-line-2);box-shadow:0 0 0 3px rgb(24 24 27/.06)}
.df-note textarea::placeholder{color:var(--c-tx-3)}
.df-note menu{display:flex;justify-content:flex-end;gap:6px;margin:10px 0 0;padding:0}
.df-note button{min-height:30px;padding:0 12px;border:1px solid var(--c-line);border-radius:var(--r-ctl);background:#fff;color:var(--c-tx-2);font:500 13px/1 var(--sans);cursor:pointer}
.df-note button:hover{background:var(--c-soft);color:var(--c-tx)}
.df-note button[data-fb=note-save]{border-color:var(--c-tx);background:var(--c-tx);color:#fff}
.df-note button[data-fb=note-save]:hover{background:#000}
.df-note .df-err{margin:8px 0 0;color:var(--c-red);font-size:12.5px}
.df-note .df-err:empty{display:none}
@media(max-width:1099px){.df-desk{display:flex;flex-direction:column;align-items:stretch}
.df-desk>.am-doc{padding:24px 20px 32px}
.df-margin{position:static;height:auto;border-left:0;border-top:1px solid var(--c-line);border-radius:0}
.df-thread{overflow:visible}
/* 窄窗口：对话放在正文后面，底部吸一条「去批准」，点后滚到对话里的批准卡 */
.df-go{position:fixed;z-index:40;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:12px;background:var(--c-tx);color:#fff;box-shadow:0 8px 30px -6px rgb(0 0 0/.35);font-size:13.5px;text-decoration:none}
.df-go span{flex:1}
.df-go b{padding:6px 12px;border-radius:8px;background:#fff;color:var(--c-tx);font-weight:500;font-size:13px}
.df-go[hidden]{display:none}
body:has(.df-go:not([hidden])) .df-margin{padding-bottom:72px}
.df-new{bottom:84px}}
@media(max-width:760px){.df-desk>.am-doc{padding:20px 16px 28px}}
@media(prefers-reduced-motion:reduce){.df-notes li,.am-ask-opt{transition:none}}
@media print{.df-bar,.df-toc,.df-margin,.df-note,.df-leader,.df-go{display:none!important}
.df-desk{display:block}}
`;
