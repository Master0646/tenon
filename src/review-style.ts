// 审查台与审查页的样式：灰色台面上的一张校样纸。离线页（tenon render）和已归档页也用 paperStyle
// 只用本机字体：页面完全离线，不加载外部字体

/** 顶栏：标志、面包屑（crumbs）和右侧状态区（end） */
const mark = '<svg aria-hidden="true" width="19" height="22" viewBox="0 0 22 25"><path fill="#f7f7f4" d="M0 6 10 0 20 6 10 12ZM0 8 9 13V24L0 19Z"/><path fill="#e0474d" d="m12 13 9-5v5l-5 3v4l-4 3z"/></svg><b>Tenon</b>';
export const masthead = (token: string, crumbs = '', end = '') => `<div class="df-mast"><a class="df-brand" href="/${encodeURIComponent(token)}/" aria-label="Tenon 首页">${mark}</a>${crumbs}<div class="df-mast-end">${end}</div></div>`;

/** 离线审查页（tenon render）的顶栏：只有标志和页面名，没有链接；渲染器的「批注」按钮放进顶栏右侧 */
export const offlineBar = `<style>
.df-offline{position:fixed;inset:0 0 auto;z-index:20}
body:has(.df-offline){padding-top:var(--bar-h)}
html:has(.df-offline){scroll-padding-top:calc(var(--bar-h) + 16px)}
html[data-theme] .am-toolbar{top:8px;right:16px;z-index:30}
html[data-theme] .am-toolbar .am-btn--reply{min-height:32px;padding:0 14px;border:1px solid #5d5d57;border-radius:2px;background:transparent;color:#f2f2ee;font:500 13px/1 var(--sans)}
html[data-theme] .am-toolbar .am-btn--reply:hover{border-color:#a3a39c;background:#2c2c2a}
html[data-theme] .am-toolbar .am-btn--reply:focus-visible{outline-color:#9db8e6}
</style><header class="df-offline"><div class="df-mast"><span class="df-brand">${mark}</span><span class="df-crumbs"><span>离线审查页</span></span></div></header>`;

/** 校对记号「‸」：标出轮到人处理的地方 */
export const caret = '<svg class="df-caret" aria-hidden="true" viewBox="0 0 12 12" width="12" height="12"><path d="M1.5 10.5 6 2.5l4.5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';

/** 纸面：色板、字体、浏览器原生部件，以及 am 渲染器的变量与正文版式。三类页面共用 */
export const paperStyle = `
:root{color-scheme:light;--desk:#e4e3de;--sheet:#f7f7f4;--ink:#1a1a1a;--ink-2:#4f4f49;--ink-3:#66665f;--rule:#cfcec7;--rule-2:#e3e2dc;--slip:#fdfdfb;--red:#d2232a;--red-ink:#b01d23;--red-bg:#f9e3e1;--blue:#2f5ba8;--blue-bg:#e7edf7;--ok:#2e6b3f;--ok-bg:#e3eee4;--warn:#8a5a00;--warn-bg:#f6ecd3;--sans:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;--serif:"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC",serif;--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--bar-h:48px;--nav-h:44px;--lift:0 1px 0 rgb(0 0 0/.05),0 10px 30px -8px rgb(40 38 30/.18);scrollbar-color:#b4b3ac var(--desk)}
html[data-theme][data-mode]{color-scheme:light;--bg:var(--desk);--paper:var(--sheet);--ink:#1a1a1a;--ink-2:#4f4f49;--ink-3:#66665f;--line:var(--rule);--line-2:var(--rule-2);--fill:#edece6;--accent:var(--blue);--accent-bg:var(--blue-bg);--ok:#2e6b3f;--ok-bg:#e3eee4;--err:#b01d23;--err-bg:#f9e3e1;--warn:#8a5a00;--warn-bg:#f6ecd3;--head-bg:var(--ink);--head-fg:var(--sheet);--font-sans:var(--sans);--font-mono:var(--mono);--font-serif:var(--serif);--radius:2px;--shadow:none;--am-fs-lead:16.5px;--am-fs-body:15px;--am-fs-text:14px;--am-fs-heading:20px}
::selection{background:#f5c6c2;color:#1a1a1a}
:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--desk);color:var(--ink);font:15px/1.6 var(--sans);caret-color:var(--red)}
button{font:inherit}
code,kbd{font-family:var(--mono)}
.df-caret{flex:none;color:var(--red)}
.df-mast{display:flex;align-items:center;gap:18px;height:var(--bar-h);padding:0 20px;background:var(--ink);color:#f2f2ee;font:14px/1.4 var(--sans)}
.df-brand{display:flex;align-items:center;gap:9px;min-height:44px;color:#fff;text-decoration:none;border-radius:2px}
.df-brand b{font:700 19px/1 var(--sans);letter-spacing:-.3px}
.df-brand:hover b{text-decoration:underline;text-underline-offset:4px;text-decoration-color:#e0474d}
.df-brand:focus-visible,.df-mast a:focus-visible,.df-mast button:focus-visible{outline-color:#9db8e6}
.df-crumbs{display:flex;align-items:center;gap:8px;min-width:0;color:#9e9e97;white-space:nowrap}
.df-crumbs a{color:#d9d9d3;text-decoration:none}
.df-crumbs a:hover{color:#fff;text-decoration:underline;text-underline-offset:4px}
.df-crumbs>span:last-child{overflow:hidden;text-overflow:ellipsis;color:#fff}
.df-mast-end{display:flex;align-items:center;gap:14px;margin-left:auto;flex:none}
.df-wait{display:inline-flex;align-items:center;gap:8px;color:#bdbdb6;font-size:13px}
.df-wait::before{content:"";width:7px;height:7px;border-radius:50%;background:#77776f}
.df-wait[data-on]{color:#f2f2ee}
.df-wait[data-on]::before{background:#5fcf86;box-shadow:0 0 0 3px rgb(95 207 134/.22)}
.df-new{border:0;border-radius:2px;background:var(--red);color:#fff;padding:6px 12px;font:600 13px/1.4 var(--sans);cursor:pointer}
.df-new:hover{background:var(--red-ink)}
@media(max-width:640px){.df-mast{gap:12px;padding:0 14px}
.df-crumbs>span:last-child,.df-crumbs>span[aria-hidden]{display:none}}
/* am 渲染器：校样纸与正文 */
html[data-theme] body{background:var(--desk);color:var(--ink)}
.am-colophon,.am-sub{display:none}
.am-doc{width:min(920px,calc(100% - 48px));max-width:none;margin:32px auto 72px;padding:52px 64px 64px;background:var(--sheet);box-shadow:var(--lift)}
.am-head{margin:0 0 32px;padding:0}
html[data-theme] .am-head h1{font:700 clamp(24px,2.6vw,32px)/1.32 var(--sans);letter-spacing:0;text-wrap:balance;overflow-wrap:anywhere}
.am-panel{position:relative;overflow:visible;background:transparent;border:0;border-top:1px solid var(--ink);border-radius:0;box-shadow:none}
.am-doc-body>.am-panel+.am-panel{margin-top:44px}
.am-panel-head{align-items:baseline;gap:12px;min-height:0;padding:14px 0 0;border:0}
.df-noid{display:none!important}
.am-panel-id{position:absolute;left:-40px;top:17px;min-width:0;padding:0;background:none;color:var(--ink-3);font:600 13px/1 var(--mono)}
html[data-theme] .am-panel-head h2{display:block;padding:0;font:700 20px/1.4 var(--sans);overflow-wrap:anywhere}
.am-panel-head h2 small{margin-left:8px;font:400 13px/1.4 var(--sans);color:var(--ink-3)}
.am-panel-body{padding:16px 0 0}
html[data-theme] .am-md p,html[data-theme] .am-md li{font:16.5px/1.85 var(--serif);color:var(--ink)}
.am-md p{margin:0 0 12px}
.am-md li+li{margin-top:6px}
html[data-theme] .am-md h3,html[data-theme] .am-md h4{margin:28px 0 8px;font:700 15px/1.5 var(--sans);color:var(--ink)}
.am-md>h3:first-child{margin-top:0}
.am-md a{color:var(--blue);text-underline-offset:3px}
.am-md strong{font-weight:700}
.am-md :not(pre)>code{padding:1px 5px;border-radius:2px;background:#ebeae4;font:.86em/1.5 var(--mono);color:#2b2b27;overflow-wrap:anywhere}
.am-md pre{border:1px solid var(--rule-2);border-radius:2px;background:#efeee9;font:13px/1.65 var(--mono)}
html[data-theme] .am-md table{font:14px/1.6 var(--sans);font-variant-numeric:tabular-nums}
.am-md th{padding:8px 14px 8px 0;border-bottom:1px solid var(--ink);font:600 12.5px/1.4 var(--sans);color:var(--ink-2)}
.am-md td{padding:10px 14px 10px 0;border-bottom:1px solid var(--rule-2);vertical-align:top}
.am-md th:last-child,.am-md td:last-child{padding-right:0}
.am-md td code{font-size:12.5px}
.am-md td[data-ev]{white-space:nowrap;font-weight:600}
.am-md td[data-ev=valid]{color:var(--ok)}
.am-md td[data-ev=missing],.am-md td[data-ev=invalid]{color:var(--red-ink)}
.am-md td[data-ev=stale]{color:var(--warn)}
html[data-theme] .am-callout{padding:12px 16px;border:1px solid var(--rule);border-radius:2px;background:#efeee9;font-family:var(--sans)}
html[data-theme] .am-callout--ok{border-color:#b7d0bc;background:var(--ok-bg)}
html[data-theme] .am-callout--warn{border-color:#e2cfa0;background:var(--warn-bg)}
html[data-theme] .am-callout--err{border-color:#e9b7b3;background:var(--red-bg)}
.am-ask{margin:0;padding:16px 0 4px;border:0;border-top:1px solid var(--rule-2);border-radius:0;background:transparent}
.am-ask-q{margin-bottom:10px;font:600 15px/1.55 var(--sans);color:var(--ink)}
.am-ask-opt{grid-template-columns:16px minmax(0,1fr);align-items:start;column-gap:10px;margin:6px 0 0;padding:10px 12px;border:1px solid var(--rule);border-radius:2px;background:var(--slip);font:14px/1.55 var(--sans);transition:border-color .15s,box-shadow .15s}
.am-ask-opt:hover{border-color:#8f8e87}
.am-ask-opt:has(:checked){border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.am-ask-opt input{top:3px;width:15px;height:15px;accent-color:var(--ink)}
.am-ask-body{display:flex;align-items:baseline;justify-content:space-between;gap:4px 10px;flex-wrap:wrap}
.am-ask-tag{padding:0;border:0;border-radius:0;color:var(--blue);font:600 12px/1.5 var(--sans)}
/* 进度行：方案 · 批准 · 实现 · 验证与证据 · 归档，当前一站标红 */
.df-stages{margin:20px 0 0;overflow:visible}
.df-stages table{width:100%;table-layout:fixed;border-collapse:collapse}
.df-stages th,.df-stages td{padding:0 8px 0 0;border:0;font:13px/1.45 var(--sans);color:var(--ink-3);text-align:start;vertical-align:top}
.df-stages th{position:relative;padding-top:18px;font-weight:500}
.df-stages th::before{content:"";position:absolute;left:0;right:0;top:5px;height:1px;background:var(--rule)}
.df-stages th::after{content:"";position:absolute;left:0;top:1px;width:9px;height:9px;box-sizing:border-box;border:1.5px solid #8f8e87;border-radius:50%;background:var(--sheet)}
.df-stages th[data-done]::after{border-color:var(--ink);background:var(--ink)}
.df-stages th[data-done]::before{background:var(--ink)}
.df-stages th:has(strong){color:var(--ink)}
.df-stages th:has(strong)::after{width:11px;height:11px;top:0;border-color:var(--ink);background:var(--ink);box-shadow:0 0 0 3px #e3e2dc}
.df-stages td strong{color:var(--ink);font-size:12.5px}
.df-stages[data-human] th:has(strong)::after{border-color:var(--red);background:var(--red);box-shadow:0 0 0 3px var(--red-bg)}
.df-stages[data-human] td strong{color:var(--red)}
@media(max-width:760px){.am-doc{width:auto;margin:0;padding:28px 20px 48px;box-shadow:none}
.am-toc{display:none!important}
.am-panel-id{position:static;align-self:baseline}
html[data-theme] .am-md p,html[data-theme] .am-md li{font-size:16px;line-height:1.8}
.df-stages th,.df-stages td{font-size:12px}
.df-stages th{padding-right:4px;white-space:nowrap}
.df-stages .df-long{display:none}
.df-stages td{display:none}}
@media print{body,html[data-theme] body{background:#fff}
.am-doc{margin:0;padding:0;box-shadow:none}}
`;

export const overviewStyle = `
*{box-sizing:border-box}
a{color:inherit}
.df-bar{position:sticky;top:0;z-index:20}
main.df-index{width:min(1060px,calc(100% - 48px));margin:28px auto 72px;padding:44px 56px 56px;background:var(--sheet);box-shadow:var(--lift)}
.df-kicker{margin:0 0 10px;font:600 13px/1.4 var(--sans);letter-spacing:.12em;color:var(--ink-3)}
.df-index h1{margin:0;font:700 clamp(28px,3.4vw,40px)/1.25 var(--sans);letter-spacing:-.01em;text-wrap:balance}
.df-index h1 em{font-style:normal;font-family:var(--mono);color:var(--red)}
.lead{margin:10px 0 0;color:var(--ink-2)}
@media(prefers-reduced-motion:no-preference){.df-index>header{animation:df-enter .5s cubic-bezier(.16,1,.3,1) both}}
@keyframes df-enter{from{opacity:0;transform:translateY(8px)}}
.df-index h2{display:flex;align-items:baseline;gap:10px;margin:44px 0 0;padding-bottom:10px;border-bottom:1px solid var(--ink);font:700 17px/1.4 var(--sans)}
.df-index h2 small{font:500 13px/1 var(--mono);color:var(--ink-3)}
.df-slip{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 28px;align-items:center;margin-top:14px;padding:20px 24px 20px 22px;border:1px solid var(--rule-2);border-left:3px solid var(--red);background:var(--slip);transition:transform .2s cubic-bezier(.2,.8,.2,1),box-shadow .2s}
.df-slip:hover{transform:translateY(-2px);box-shadow:var(--lift)}
/* 下划线从左往右画出来 */
.df-slip-title,.id{background:linear-gradient(currentColor,currentColor) 0 100%/0 1.5px no-repeat;-webkit-box-decoration-break:clone;box-decoration-break:clone;transition:background-size .25s cubic-bezier(.2,.8,.2,1)}
.df-slip-title{font:700 20px/1.45 var(--sans);color:var(--ink);text-decoration:none;overflow-wrap:anywhere;background-image:linear-gradient(var(--red),var(--red))}
.df-slip-title:hover,tbody tr:hover .id{background-size:100% 1.5px}
.df-slip-node{display:flex;align-items:center;gap:8px;margin-top:6px;color:var(--ink-2);font-size:14px}
.df-slip-node b{color:var(--red);font-weight:700}
.change-id{display:block;margin-top:2px;font:12.5px/1.5 var(--mono);color:var(--ink-3);overflow-wrap:anywhere}
.review-link{display:inline-flex;align-items:center;gap:10px;padding:11px 20px;border-radius:2px;background:var(--red);color:#fff;font:700 15px/1.3 var(--sans);letter-spacing:.06em;text-decoration:none;white-space:nowrap}
.review-link{transition:background-color .15s,transform .1s}
.review-link:hover{background:var(--red-ink)}
.review-link:active{transform:translateY(1px)}
.review-link svg{transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.review-link:hover svg{transform:translateX(3px)}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}
th,td{padding:14px 16px 14px 0;text-align:start;vertical-align:top}
th{padding-block:10px;border-bottom:1px solid var(--rule);color:var(--ink-3);font:500 12.5px/1.4 var(--sans)}
td{border-bottom:1px solid var(--rule-2);overflow-wrap:anywhere}
th:last-child,td:last-child{padding-right:0;text-align:end}
tbody tr{position:relative}
tbody tr:hover{background:#efeee9}
.active th:first-child{width:46%}
.active th:nth-child(2){width:26%}
.id{font:600 16px/1.5 var(--sans);color:var(--ink);text-decoration:none}
.id::after{content:"";position:absolute;inset:0}
.id:focus-visible{outline:0}
tbody tr:has(.id:focus-visible){outline:2px solid var(--blue);outline-offset:-2px}
.node{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:14px;color:var(--ink-2)}
.node::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}
.node[data-human]{color:var(--red)}
.reason{display:block;margin-top:2px;font-size:13px;color:var(--ink-3)}
.num{font:13.5px/1.5 var(--mono);color:var(--ink-2)}
.ticks{display:flex;gap:3px;margin-top:8px}
.ticks i{width:10px;height:4px;background:var(--rule)}
.ticks i[data-on]{background:var(--ink)}
td:last-child .ticks{justify-content:flex-end}
.stale{display:block;color:var(--warn);font:12.5px/1.5 var(--sans)}
.arch th:last-child{width:22%}
.arch .id{font-weight:500;font-size:15px}
details.df-archived>summary{list-style:none;cursor:pointer}
details.df-archived>summary::-webkit-details-marker{display:none}
details.df-archived>summary h2{pointer-events:none}
details.df-archived>summary h2::after{content:"";width:8px;height:8px;margin-left:auto;border:solid var(--ink-2);border-width:0 1.5px 1.5px 0;transform:translateY(-3px) rotate(45deg);transition:transform .2s}
details.df-archived[open]>summary h2::after{transform:translateY(1px) rotate(-135deg)}
details.df-archived>summary:hover h2{color:var(--blue)}
details.df-archived>summary:focus-visible{outline:2px solid var(--blue);outline-offset:4px}
.df-new{position:fixed;z-index:30;top:calc(var(--bar-h) + 12px);left:50%;transform:translateX(-50%);padding:9px 16px;box-shadow:0 8px 24px -6px rgb(0 0 0/.35)}
.empty{margin:0;padding:22px 0;color:var(--ink-3)}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.6 var(--mono);color:var(--ink-2)}
.df-error{max-width:820px}
@media(max-width:760px){main.df-index{width:auto;margin:0;padding:26px 18px 44px;box-shadow:none}
.df-index h1{font-size:26px}
.df-slip{grid-template-columns:1fr;padding:16px 16px 16px 15px}
.review-link{justify-self:stretch;justify-content:center;min-height:44px}
table,tbody{display:block}
thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
tbody tr{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding:14px 0;border-bottom:1px solid var(--rule-2)}
td{padding:0;border:0}
td:first-child,.active td:nth-child(2){grid-column:1/-1}
td:last-child{text-align:end}
.active td:nth-child(3){text-align:start}
.ticks,td:last-child .ticks{justify-content:flex-start}}
@media(prefers-reduced-motion:reduce){.review-link,.review-link svg,.df-slip,.df-slip-title,.id,details.df-archived>summary h2::after{transition:none}
.df-slip:hover{transform:none}}
`;

/** 已归档的只读页：顶栏固定在上面，正文是居中的校样纸 */
export const archivedStyle = `
.am-toolbar,.am-toc,.am-comment,.am-comment-btn,.am-reply,.am-reply-bar,.am-remark-pop,.am-remark-hover{display:none!important}
.df-ro{position:fixed;inset:0 0 auto;z-index:20}
body:has(.df-ro){padding-top:var(--bar-h)}
`;

/** 审查台里的变更页：校样纸 + 页边栏（要你做什么、待拍板、批注、批准）；窄窗口排成一列，批准栏吸在底部 */
export const workbenchStyle = `
*{box-sizing:border-box}
html{scroll-padding-top:calc(var(--bar-h) + var(--nav-h) + 20px)}
.am-toolbar,.am-toc,.am-comment,.am-comment-btn,.am-reply,.am-reply-bar,.am-remark-pop,.am-remark-hover{display:none!important}
.df-bar{position:sticky;top:0;z-index:50}
.df-desk{display:grid;grid-template-columns:minmax(0,860px) 340px;justify-content:center;align-items:start;gap:28px;padding:28px 24px 72px}
.df-desk>.am-doc{width:auto;min-width:0;max-width:none;margin:0;padding:44px 64px 64px}
.df-moved{display:none!important}
.df-headmeta{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin-top:8px;font-size:13px;color:var(--ink-3)}
.df-headmeta code{font:12.5px/1.5 var(--mono);color:var(--ink-2);overflow-wrap:anywhere}
.df-headmeta b{font-weight:600;color:var(--ink-2)}
.df-headmeta b[data-human]{color:var(--red)}
.df-toc{position:sticky;top:var(--bar-h);z-index:20;display:flex;gap:2px;height:var(--nav-h);margin:0 -64px 32px;padding:0 54px;background:var(--sheet);border-bottom:1px solid var(--rule);overflow-x:auto;scrollbar-width:none}
.df-toc::-webkit-scrollbar{display:none}
.df-toc a{display:flex;align-items:center;gap:6px;padding:0 10px;margin-bottom:-1px;border-bottom:2px solid transparent;color:var(--ink-2);font:500 14px/1 var(--sans);text-decoration:none;white-space:nowrap}
.df-toc a:hover{color:var(--ink);background:#efeee9}
.df-toc a[aria-current=true]{color:var(--ink);font-weight:700;border-bottom-color:var(--red)}
.df-toc a small{font:12px/1 var(--mono);color:var(--ink-3)}
.df-toc a[data-same]::after{content:"";width:5px;height:5px;border-radius:50%;background:var(--ok)}
.df-margin{position:sticky;top:calc(var(--bar-h) + 28px);display:flex;flex-direction:column;max-height:calc(100dvh - var(--bar-h) - 48px);overflow:auto;background:var(--sheet);box-shadow:var(--lift);font:14px/1.6 var(--sans);overscroll-behavior:contain}
.df-margin>*{padding:18px 22px;border-bottom:1px solid var(--rule-2)}
.df-margin h2,.df-margin .df-decision h3{display:flex;align-items:center;gap:8px;margin:0 0 6px;font:700 15px/1.4 var(--sans);color:var(--ink)}
.df-margin h2 small{font:500 12.5px/1 var(--mono);color:var(--ink-3)}
.df-todo p{margin:0;color:var(--ink-2)}
.df-todo[data-human] p{color:var(--ink)}
.df-decision:empty{display:none}
.df-todo-hint{display:none}
.df-ask-edit{display:none}
.df-decision h3+.am-ask{border-top:0;padding-top:4px}
.df-decision ul{margin:4px 0 0;padding-left:18px}
.df-decision li{margin:6px 0;font-size:14px;color:var(--ink-2)}
.df-decision li strong{color:var(--ink)}
.df-hint{margin:0;font-size:13px;color:var(--ink-3)}
.df-notes ol{display:grid;gap:10px;margin:12px 0 0;padding:0;list-style:none}
.df-notes ol:empty{display:none}
.df-notes li{position:relative;padding:10px 12px 8px;border:1px solid var(--rule);background:var(--slip);cursor:pointer;transition:border-color .15s,box-shadow .15s}
.df-notes li:hover,.df-notes li:focus-visible,.df-notes li[data-on]{border-color:var(--red);box-shadow:0 0 0 1px var(--red);outline:0}
.df-notes li small{display:block;font-size:12px;color:var(--ink-3)}
.df-notes li q{display:-webkit-box;margin-top:2px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;quotes:none;font:14px/1.65 var(--serif);color:var(--ink-2);text-decoration:underline 1.5px var(--red);text-underline-offset:4px}
.df-notes li p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.df-notes li button{position:absolute;top:6px;right:6px;padding:2px 6px;border:0;border-radius:2px;background:transparent;color:var(--ink-3);font-size:12.5px;cursor:pointer}
.df-notes li button:hover{background:var(--red-bg);color:var(--red-ink)}
.df-sign{position:sticky;bottom:0;display:grid;gap:10px;margin-top:auto;border-top:1px solid var(--ink);border-bottom:0;background:var(--sheet)}
.df-sign-ver{display:flex;align-items:baseline;justify-content:space-between;gap:12px;color:var(--ink-3);font-size:13px}
.df-sign-ver code{font:600 14px/1 var(--mono);letter-spacing:.04em;color:var(--ink)}
.df-sign p{margin:0;color:var(--ink-2)}
.df-sign button{width:100%;border-radius:2px;cursor:pointer;font:700 15px/1.3 var(--sans)}
.df-sign button[data-df=approve]{padding:13px 16px;border:0;background:var(--red);color:#fff;font-size:16px;letter-spacing:.12em}
.df-sign button[data-df=approve]:hover{background:var(--red-ink)}
.df-sign button[data-df=archive],.df-sign button[data-fb=send]{padding:11px 16px;border:1px solid var(--ink);background:var(--slip);color:var(--ink)}
.df-stamp{display:grid;gap:8px;padding:12px 14px 14px;border:1.5px solid var(--red);border-radius:2px;background:var(--slip)}
.df-stamp-cap{margin:0;font:700 13px/1.4 var(--sans);letter-spacing:.12em;color:var(--red)}
.df-sign button[data-df=archive]:hover{background:#efeee9}
.df-sign button[data-fb=send]:hover{background:#efeee9}
.df-sign button[data-df=archive][data-armed]{border-color:var(--red);background:var(--red);color:#fff}
.df-sign button:disabled{opacity:.55;cursor:progress}
.df-sign button[hidden]{display:none}
.df-msg{font-size:13px}
.df-msg:empty{display:none}
.df-msg[data-tone=err]{color:var(--red-ink)}
.df-ask-last{margin-left:.6em;font:500 12px/1.5 var(--sans);color:var(--ink-3)}
.df-ask-why{display:grid;gap:4px;margin:8px 0 0;font-size:13px;color:var(--ink-3)}
.df-ask-why[hidden]{display:none}
.df-ask-why input{width:100%;box-sizing:border-box;padding:7px 10px;border:1px solid var(--rule);border-radius:2px;background:var(--slip);font:14px/1.5 var(--sans);color:var(--ink)}
.df-ask-why input:focus-visible{outline:2px solid var(--ink);outline-offset:-1px}
.df-ask-warn{display:grid;gap:8px;padding:10px 12px;border-left:3px solid var(--red);background:var(--red-bg)}
.df-ask-warn[hidden]{display:none}
.df-sign .df-ask-warn p{color:var(--ink);font-size:13.5px}
.df-ask-warn p b{font-weight:700}
.df-sign .df-ask-warn button{padding:9px 14px;border:1px solid var(--ink);background:var(--slip);color:var(--ink);font-size:14px}
.df-sign .df-ask-warn button:hover{background:#efeee9}
.df-seal{display:inline-flex;align-items:center;gap:10px;justify-self:start;padding:5px 12px;border:2px solid var(--red);color:var(--red);font:700 14px/1.4 var(--sans);letter-spacing:.18em}
.df-seal small{font:500 12.5px/1.4 var(--sans);letter-spacing:0;color:var(--red-ink)}
.df-approval-history{border-bottom:0}
.df-approval-history>summary{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none;font-weight:600;color:var(--ink-2)}
.df-approval-history>summary::-webkit-details-marker{display:none}
.df-approval-history>summary::after{content:"";width:7px;height:7px;margin-left:auto;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg)}
.df-approval-history[open]>summary::after{transform:translateY(2px) rotate(-135deg)}
.df-approval-history>summary:hover{color:var(--ink)}
.df-approval-history ol{display:grid;gap:12px;margin:12px 0 0;padding:0;list-style:none}
.df-approval-history li{padding-top:12px;border-top:1px solid var(--rule-2);font-size:13px;color:var(--ink-2)}
.df-approval-history time,.df-approval-history code{font:12px/1.5 var(--mono)}
.df-approval-history ul{display:grid;gap:6px;margin:8px 0 0;padding:0;list-style:none}
.df-approval-history li li{padding:0;border:0}
.df-approval-history li li b{display:block;color:var(--ink);font-weight:600}
.df-approval-history li li small{display:block;color:var(--ink-2)}
.df-approval-history p{margin:6px 0 0}
.df-leader{position:fixed;inset:0;z-index:45;display:none;width:100%;height:100%;pointer-events:none;overflow:visible}
.df-leader[data-on]{display:block}
.df-leader path{fill:none;stroke:var(--red);stroke-width:1.5;stroke-dasharray:1}
@media(prefers-reduced-motion:no-preference){.df-leader[data-on] path{animation:df-draw .4s cubic-bezier(.16,1,.3,1)}}
@keyframes df-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.df-leader circle{fill:var(--red)}
::highlight(df-marked){background-color:rgb(210 35 42/.1);text-decoration:underline 2px #d2232a;text-underline-offset:4px}
::highlight(df-marked-on){background-color:rgb(210 35 42/.22)}
::highlight(df-quote){background-color:#f5c6c2;color:#1a1a1a}
.df-note{position:fixed;inset:auto;box-sizing:border-box;width:min(420px,calc(100vw - 16px));max-height:calc(100dvh - 16px);margin:0;padding:14px 16px 12px;overflow:auto;border:1px solid var(--rule);border-top:2px solid var(--red);border-radius:2px;background:var(--slip);color:var(--ink);box-shadow:0 14px 36px -10px rgb(30 28 20/.35);font:14px/1.55 var(--sans)}
.df-note h2{display:flex;align-items:center;gap:8px;margin:0 0 8px;font:700 14px/1.4 var(--sans)}
.df-note blockquote{display:-webkit-box;margin:0 0 10px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;font:14px/1.65 var(--serif);color:var(--ink-2);white-space:pre-wrap;overflow-wrap:anywhere;text-decoration:underline 1.5px var(--red);text-underline-offset:4px}
.df-note textarea{display:block;width:100%;min-height:64px;max-height:200px;margin:0;padding:8px 10px;border:1px solid var(--rule);border-radius:2px;background:#fff;color:var(--ink);font:inherit;resize:vertical}
.df-note textarea:focus-visible{outline:2px solid var(--blue);outline-offset:0;border-color:transparent}
.df-note textarea::placeholder{color:var(--ink-3)}
.df-note menu{display:flex;justify-content:flex-end;gap:8px;margin:10px 0 0;padding:0}
.df-note button{min-height:34px;padding:6px 14px;border:1px solid var(--rule);border-radius:2px;background:transparent;color:var(--ink-2);font:600 13px/1.4 var(--sans);cursor:pointer}
.df-note button:hover{border-color:var(--ink-3);color:var(--ink)}
.df-note button[data-fb=note-save]{border-color:var(--ink);background:var(--ink);color:#fff}
.df-note button[data-fb=note-save]:hover{background:#333}
.df-note .df-err{margin:8px 0 0;color:var(--red-ink);font-size:13px}
.df-note .df-err:empty{display:none}
@media(max-width:1099px){.df-desk{display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0;background:var(--sheet)}
.df-desk>.am-doc,.df-margin{display:contents}
.df-desk .am-head{order:1;margin:0;padding:26px 22px 8px}
.df-todo{order:2}.df-decision{order:3}.df-notes{order:4}
html[data-df-notes="0"] .df-notes{display:none}
html[data-df-notes="0"] .df-todo-hint{display:block;margin-top:4px;font-size:13.5px;color:var(--ink-3)}
.df-margin>.df-todo{padding-block:14px}
.df-toc{order:5;margin:0;padding:0 12px;border-top:1px solid var(--rule-2)}
.df-desk .am-doc-layout{order:6;padding:20px 22px 40px 62px}
.df-sign{order:7;z-index:30;margin:0;padding:12px 22px calc(12px + env(safe-area-inset-bottom));box-shadow:0 -8px 24px -12px rgb(30 28 20/.28);grid-template-columns:minmax(0,1fr) auto;align-items:center}
.df-sign>*{grid-column:1/-1}
.df-sign button[data-fb=send]{padding:8px 14px;font-size:14px}
.df-stamp{grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:14px;row-gap:2px;padding:8px 8px 8px 14px}
.df-stamp-cap,.df-sign-ver{grid-column:1}
.df-sign-ver{justify-content:flex-start}
.df-stamp button{grid-column:2;grid-row:1/span 2;width:auto;min-width:8.5em}
/* 待拍板收成一行「问题 → 已选项」，点「改选」才展开选项，让方案要点进首屏 */
.df-decision .am-ask:not([data-open]){padding:8px 0 6px}
.df-decision .am-ask:not([data-open]) .am-ask-q{float:left;width:auto;margin:0 .5em 0 0;font-weight:500;color:var(--ink-2)}
.df-decision .am-ask:not([data-open]) .am-ask-opt:not(:has(:checked)),.df-decision .am-ask:not([data-open]) .am-ask-opt input,.df-decision .am-ask:not([data-open]) .am-ask-tag,.df-decision .am-ask:not([data-open]) .df-ask-last{display:none}
/* 收成一行时，选了非推荐项（或已写理由）仍露出理由框：不点「改选」也能写，理由不会因为看不见而漏掉 */
.df-decision .am-ask:not([data-open]) .df-ask-why{clear:both;padding-top:6px}
.df-decision .am-ask:not([data-open]) .am-ask-opt{display:inline-block;max-width:100%;margin:0;padding:0;border:0;background:none;box-shadow:none;font-weight:600}
.df-decision .am-ask:not([data-open]) .am-ask-body{display:inline}
.df-decision .am-ask:not([data-open]) .am-ask-opt::before{content:"→ ";font-weight:400;color:var(--ink-3)}
.df-ask-edit{display:inline;margin-left:.6em;padding:4px 2px;border:0;background:none;color:var(--ink-2);font:500 13.5px/1 var(--sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.df-ask-edit:hover{color:var(--ink)}
.am-ask[data-open] .df-ask-edit{display:block;margin:8px 0 0}
.df-sign:not(:has(button:not([hidden]))){position:static;box-shadow:none}
.df-approval-history{order:8;padding-bottom:40px}
.df-margin>*{padding-inline:22px}}
@media(max-width:760px){.df-desk .am-doc-layout{padding:24px 20px 36px}
.df-desk .am-head{padding:22px 20px 6px}
.df-margin>*,.df-sign{padding-inline:20px}
.df-stamp-cap{display:none}.df-ask-warn p span{display:none}
.df-sign-ver{flex-direction:column;align-items:flex-start;gap:2px}}
@media(prefers-reduced-motion:reduce){.df-notes li,.am-ask-opt{transition:none}}
@media print{.df-bar,.df-toc,.df-margin,.df-note,.df-leader{display:none!important}
.df-desk{display:block;padding:0}}
`;
