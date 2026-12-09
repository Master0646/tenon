// Shared by the review server's pages. The offline renderer owns its own theme.
export const masthead = (token: string) => `<div class="df-mast"><a class="df-brand" href="/${encodeURIComponent(token)}/" aria-label="Tenon 首页"><svg aria-hidden="true" width="25" height="28" viewBox="0 0 22 25"><path fill="#164838" d="M0 6 10 0 20 6 10 12ZM0 8 9 13V24L0 19Z"/><path fill="#7e9f68" d="m12 13 9-5v5l-5 3v4l-4 3z"/></svg><b>Tenon</b></a><span class="df-local">本地工作区</span></div>`;

export const joinery = `<svg class="joinery" viewBox="0 0 340 180" aria-hidden="true" focusable="false">
<defs><pattern id="dots" width="20" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="#587c68"/></pattern></defs>
<rect width="340" height="170" fill="url(#dots)"/>
<g stroke="#9eb99b" stroke-width="1" stroke-linejoin="round">
<path fill="#62866f" d="m46 56 45-25 69 34-45 24z"/><path fill="#355e4b" d="m46 56 69 33v48l-69-34z"/><path fill="#60846b" d="m115 89 45-24v47l-45 25z"/>
<path fill="#bcd49f" d="m129 91 16-9 31 15-16 9z"/><path fill="#85a581" d="m129 91 31 15v23l-31-15z"/><path fill="#afc899" d="m160 106 16-9v23l-16 9z"/>
<path fill="none" stroke-dasharray="4 5" d="m178 98 41 20m-57-10 41 20"/>
<path fill="#61846c" d="m193 101 64 31v46l-64-31z"/><path fill="#a1bc91" d="m257 132 46-25v47l-46 24z"/><path fill="#91af8c" d="m193 101 46-25 64 31-46 25z"/><path fill="#a2bd90" d="m193 101 46-25v47l-46 25z"/><path fill="#264c3d" d="m208 109 17-9v19l-17 9z"/>
</g></svg>`;

export const sharedStyle = `
:root{color-scheme:light;--canvas:#f8f8f2;--paper:#fffef8;--ink:#1d332b;--muted:#53685d;--rule:#d4dccf;--fill:#edf1e7;--green:#164838;--mint:#d7ebae;--serif:"Songti SC","Noto Serif CJK SC","STSong",Georgia,serif;--sans:Inter,-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;--mono:ui-monospace,"SF Mono",Menlo,monospace;--gutter:clamp(18px,4.85vw,72px);--inset:max(var(--gutter),calc((100vw - 1280px)/2));scrollbar-color:#aebcae var(--canvas)}
::selection{background:#d2e4c5;color:var(--ink)}
:focus-visible{outline:2px solid #437657;outline-offset:3px}
.df-mast{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 var(--inset);height:68px;background:var(--canvas);border-bottom:1px solid var(--rule);font:500 16px/1 var(--sans);color:var(--ink)}
.df-brand,.df-local{display:flex;align-items:center;gap:10px}
.df-brand b{font:700 28px/1 var(--sans);letter-spacing:-1px}
.df-mast .df-brand{min-height:44px;color:var(--ink);text-decoration:none;border-radius:4px}
.df-mast .df-brand:hover{color:var(--green);text-decoration:underline;text-underline-offset:3px}
.df-local{color:var(--muted);font-size:14px}
.df-local::before,.node::before,.df-wait::before{content:"";width:7px;height:7px;border-radius:50%;background:#528366;flex:none}
@media(max-width:640px){.df-mast{height:50px}
.df-brand b{font-size:22px}}
`;

export const overviewStyle = `
*{box-sizing:border-box}
body{margin:0;background:var(--canvas);color:var(--ink);font:16px/1.55 var(--sans)}
a{color:inherit;text-decoration:none}
a:hover{color:var(--green);text-decoration:underline;text-underline-offset:3px}
.nav{position:sticky;top:0;z-index:5}
main{max-width:calc(1280px + 2 * var(--gutter));padding:36px var(--gutter) 64px;margin:auto}
h1,.focus h2{font:600 clamp(30px,3.3vw,46px)/1.25 var(--serif);margin:0;overflow-wrap:anywhere}
.lead{margin:12px 0 32px;color:var(--muted)}
.overview-idle{display:grid;grid-template-columns:minmax(0,1fr) min(34%,340px);align-items:center;gap:clamp(12px,3vw,42px);padding:clamp(16px,2vw,28px) clamp(16px,3vw,40px);background:var(--fill);border-radius:13px}
.overview-idle .lead{margin-bottom:0}
.overview-idle .joinery{display:block;width:100%;height:auto}
.focus{position:relative;isolation:isolate;overflow:hidden;padding:22px 30px;border-radius:13px;color:#f5f8e9;background:var(--green)}
.focus h2{font-size:clamp(24px,2.6vw,36px);margin:13px 0 7px}
.focus p{margin:0;color:#d5e2d5}
.focus-copy{max-width:68%;position:relative}
.focus .node{color:var(--mint)}
.focus .node::before{background:currentColor}
.review-link{display:inline-flex;gap:16px;align-items:center;margin-top:16px;background:var(--mint);color:var(--ink);padding:7px 14px;border-radius:5px;font-weight:600}
.review-link:hover{background:#e3f3bf}
.focus .joinery{position:absolute;z-index:-1;right:3%;top:50%;transform:translateY(-50%);width:29%;height:90%}
.change-tabs{display:flex;gap:24px;margin:32px 0 12px}
.change-tabs button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 2px;border:0;border-bottom:3px solid transparent;background:transparent;font:600 18px/1.4 var(--sans);color:var(--muted);cursor:pointer}
.change-tabs button:hover,.change-tabs button[aria-selected=true]{color:var(--green)}
.change-tabs button[aria-selected=true]{border-bottom-color:currentColor}
.change-tabs small,.change-id,.num{font:14px/1.5 var(--mono);color:var(--muted)}
table{border-collapse:collapse;width:100%;table-layout:fixed}
th,td{text-align:start;padding:12px clamp(8px,1.5vw,20px)}
th:first-child,td:first-child{padding-left:0}
th{color:var(--muted);font-size:13px;font-weight:500;border-bottom:1px solid #aab8a8}
.active th:first-child{width:51%}
.active th:nth-child(2){width:21%}
td{border-bottom:1px solid var(--rule);padding-block:17px;overflow-wrap:anywhere}
tbody tr{position:relative}
tbody tr:hover{background:var(--fill)}
.id{font-size:18px;font-weight:600}
.id::after{content:"";position:absolute;inset:0}
.change-id,.reason{display:block;margin-top:3px;font-size:13px;color:var(--muted)}
.node{display:inline-flex;align-items:center;gap:8px;color:#365972;font-weight:600;font-size:15px}
.node::before{background:currentColor}
.node[data-human]{color:#4d642b}
.active td:last-child{position:static;padding-right:36px}
.row-arrow{position:absolute;right:12px;color:var(--muted);pointer-events:none}
.num{font-variant-numeric:tabular-nums}
.num progress{display:block;appearance:none;accent-color:var(--green);width:70px;height:4px;margin-top:7px;border:0;border-radius:4px;background:var(--rule);overflow:hidden}
progress::-webkit-progress-bar{background:var(--rule)}
progress::-webkit-progress-value{background:#64856b}
progress::-moz-progress-bar{background:#64856b}
.stale{color:#8b551e;font:13px var(--sans)}
.arch th:last-child{width:20%}
.df-new{position:fixed;z-index:10;top:76px;left:50%;transform:translateX(-50%);border:0;border-radius:6px;background:var(--green);color:white;padding:10px 16px;cursor:pointer}
.empty{padding:24px 0;color:var(--muted)}
pre{white-space:pre-wrap;overflow-wrap:anywhere}
@media(max-width:700px){main{padding-top:24px}
.focus{padding:20px}
.focus-copy{max-width:100%}
.focus .joinery{display:none}
.change-tabs{margin-top:24px}
table,tbody{display:block}
thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
tbody tr{display:grid;grid-template-columns:1fr auto;gap:8px;padding:14px 0;border-bottom:1px solid var(--rule)}
td{border:0;padding:0}
td:first-child,td:nth-child(2){grid-column:1/-1}
.arch td:nth-child(2){color:var(--muted)}
.active td:last-child{padding:0}
.row-arrow{display:none}
.num progress{display:inline-block;margin:0 8px;vertical-align:middle}
.id{font-size:17px}
.lead{margin-bottom:22px}}
`;

export const documentStyle = `
html[data-theme][data-mode]{color-scheme:light;--bg:var(--canvas);--paper:#fffef8;--ink:#1d332b;--ink-2:var(--muted);--ink-3:#617366;--fill:#edf1e7;--line:var(--rule);--line-2:var(--rule);--accent:var(--green);--accent-bg:#e3eddd;--ok:#315f3f;--ok-bg:#e3efdf;--warn:#81551a;--warn-bg:#fbefcf;--err:#9b322e;--err-bg:#f8e6df;--head-bg:var(--fill);--head-fg:var(--green);--font-sans:var(--sans);--font-mono:var(--mono);--font-serif:var(--serif);--radius:6px}
html[data-theme] .am-md,html[data-theme] .am-callout{font-family:var(--sans)}
html[data-theme] .am-panel-head h2,html[data-theme] .am-head h1{font-family:var(--serif)}
html[data-theme] .am-md p,html[data-theme] .am-md li{font-size:16px;line-height:1.65}
.am-panel{border:0;background:transparent;box-shadow:none;border-radius:0}
.am-panel-head{align-items:center;gap:10px;padding-bottom:10px}
html[data-theme] .am-panel-head h2{font-size:clamp(21px,2vw,28px);padding:0;overflow-wrap:anywhere}
.am-panel-id{border-radius:4px;min-width:26px;height:26px;font:14px/1 var(--mono)}
.am-panel-body{padding:16px 0 4px}
.am-doc-body>.am-panel+.am-panel{margin-top:32px}
.am-toolbar,.am-btn--reply,.am-btn--remark,.am-btn--remark-clear,.am-comment,.am-comment-btn,.am-reply,.am-reply-bar,.am-remark-pop,.am-remark-hover{display:none!important}
.am-doc{overflow-wrap:anywhere}
th:first-child,td:first-child{padding-left:0}
.df-ro{position:fixed;inset:0 0 auto;z-index:10;background:var(--canvas)}
.df-ro p{margin:0 auto;padding:10px var(--inset);display:flex;align-items:center;gap:20px;color:var(--muted);font:14px var(--sans);border-bottom:1px solid var(--rule)}
.df-ro a,.df-bar a{color:var(--muted);text-decoration:none}
.df-ro a:hover,.df-bar a:hover{text-decoration:underline}
body:has(.df-ro){padding-top:106px}
`;

export const workbenchStyle = `
body{padding-top:var(--df-bar-h,220px)}
html{scroll-padding-top:calc(var(--df-bar-h,220px) + 16px)}
.df-bar{position:fixed;left:0;right:0;top:0;z-index:50;background:var(--canvas);font:14px/1.45 var(--sans);color:var(--ink);max-height:50dvh;overflow:auto}
.df-heading{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 24px;align-items:center;margin:0 var(--inset);padding:14px 0 16px;border-bottom:1px solid #becbbb}
.df-heading>a{justify-self:start;grid-column:1/-1}
.df-title h1{margin:0;font:600 clamp(26px,3.1vw,42px)/1.25 var(--serif);overflow-wrap:anywhere}
.df-meta{display:flex;gap:5px 14px;align-items:center;flex-wrap:wrap;color:var(--muted);margin-top:8px;font-size:13px}
.df-meta code{font:13px/1.5 var(--mono);overflow-wrap:anywhere}
.df-actions{display:flex;justify-content:flex-start;align-items:flex-start;flex-direction:column;gap:12px;color:var(--muted)}
.df-approval{display:grid;justify-items:center;gap:4px}
.df-msg:empty{display:none}
.df-msg:not(:empty){grid-column:1/-1}
.df-msg[data-tone=err],.df-dlg .df-err{color:var(--err)}
.df-bar button,.df-approval-panel button,.df-dlg button{border:1px solid var(--rule);border-radius:5px;background:var(--paper);color:var(--ink);padding:7px 12px;cursor:pointer;font:500 14px/1.4 var(--sans)}
.df-bar button[data-df],.df-approval-panel button[data-df],.df-dlg button[data-df=confirm],.df-dlg button[data-fb=send]{color:white;background:var(--green);border-color:var(--green)}
.df-bar button[data-df],.df-approval-panel button[data-df]{padding:10px 16px;font-weight:600}
.df-approval button::before{content:"";display:inline-block;width:6px;height:11px;margin-right:10px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.df-bar button:hover,.df-approval-panel button:hover,.df-dlg button:hover{border-color:#739175}
.df-bar button:disabled,.df-approval-panel button:disabled,.df-dlg button:disabled{opacity:.55;cursor:progress}
.df-bar button[hidden],.df-approval-panel button[hidden]{display:none}
.df-bar .df-new,.df-approval-panel .df-new{background:#e5efde;color:var(--green)}
.am-head{display:none!important}
.am-doc{max-width:none;padding:24px var(--inset) 80px}
.am-doc-layout{padding:0}
.df-toc{position:fixed;z-index:40;left:var(--inset);top:calc(var(--df-bar-h,220px) + 20px);bottom:20px;width:48px;overflow:auto;font:15px/1.45 var(--sans)}
.df-toc-toggle{display:flex;align-items:center;gap:12px;width:100%;min-height:40px;margin-bottom:8px;padding:10px;border:0;border-radius:5px;background:transparent;color:var(--muted);font:600 15px/1.45 var(--sans);cursor:pointer}
.df-toc-toggle:hover{background:var(--fill);color:var(--green)}
.df-toc-icon{display:block;flex:none;width:16px;height:12px;border-block:1.5px solid currentColor;position:relative}
.df-toc-icon::after{content:"";position:absolute;left:0;right:5px;top:4px;border-top:1.5px solid currentColor}
.df-toc-label{white-space:nowrap}
.df-toc a{display:block;padding:10px 12px;text-decoration:none;color:var(--muted);border-radius:5px;overflow-wrap:anywhere}
.df-toc a:hover{background:var(--fill)}
.df-toc a[aria-current=true]{color:var(--green);background:#e4eddf;box-shadow:inset 3px 0 var(--green);font-weight:600}
.df-toc small{display:block;font-size:12px;font-weight:400}
.df-toc[data-expanded=false] .df-toc-label,.df-toc[data-expanded=false] a>:is(span,small){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.df-toc[data-expanded=false] a{display:flex;align-items:center;min-height:32px;padding:8px 6px;box-shadow:none;background:transparent}
.df-toc[data-expanded=false] a::before{content:"";width:16px;height:3px;background:#899b8c;transform-origin:left center;transition:width .18s ease,background-color .18s ease}
.df-toc[data-expanded=false] a:nth-child(3n+2)::before{width:24px}
.df-toc[data-expanded=false] a:nth-child(3n)::before{width:12px}
.df-toc[data-expanded=false] a[aria-current=true]::before{width:24px;background:var(--green)}
.df-toc[data-expanded=false] a:hover::before,.df-toc[data-expanded=false] a:focus-visible::before{width:34px;background:var(--green)}
.df-toc[data-expanded=false] a:hover,.df-toc[data-expanded=false] a:focus-visible{background:var(--fill)}
.df-toc-popover{position:fixed;inset:auto;margin:0;padding:7px 10px;border:1px solid var(--rule);border-radius:5px;background:var(--paper);color:var(--ink);box-shadow:0 6px 18px rgb(29 51 43/.12);font:13px/1.4 var(--sans);max-width:260px;transform:translateY(-50%)}
.df-toc[data-expanded=true]{width:min(220px,calc(100vw - 2 * var(--inset)));padding-right:18px;border-right:1px solid var(--rule);background:var(--canvas)}
.df-approval-panel{position:fixed;z-index:35;top:calc(var(--df-bar-h,220px) + 20px);right:var(--inset);bottom:20px;width:224px;overflow:auto;padding:18px 16px;border-left:1px solid var(--rule);background:var(--canvas);font:14px/1.5 var(--sans)}
.df-approval-panel h2{margin:0 0 14px;font:600 20px/1.3 var(--serif);color:var(--ink)}
.df-approval-panel .df-meta{display:grid;gap:6px;margin:0 0 18px;padding-bottom:16px;border-bottom:1px solid var(--rule)}
.df-approval-panel .df-meta code{font-size:12px}
.df-approval-panel .df-actions .df-approval{justify-items:start}
.df-approval-panel>.df-wait{max-width:none}
.df-approval-panel .df-msg:not(:empty){display:block;margin-top:12px;color:var(--muted)}
.df-approval-history{margin-top:22px;padding-top:18px;border-top:1px solid var(--rule)}
.df-approval-history h3{margin:0 0 12px;font:600 16px/1.4 var(--sans);color:var(--ink)}
.df-approval-history ol{display:grid;gap:14px;margin:0;padding:0;list-style:none}
.df-approval-history li{padding-bottom:14px;border-bottom:1px solid var(--rule)}
.df-approval-history li:last-child{padding-bottom:0;border-bottom:0}
.df-approval-entry{display:grid;gap:3px;color:var(--muted);font-size:12px}
.df-approval-entry time,.df-approval-history code{font:12px/1.4 var(--mono);overflow-wrap:anywhere}
.df-approval-history code{display:block;margin-top:7px;color:var(--muted)}
.df-approval-history ul{display:grid;gap:6px;margin:9px 0 0;padding:0;list-style:none}
.df-approval-history li li{display:grid;gap:2px;padding:0;border:0;font-size:13px}
.df-approval-history li li span{color:var(--muted)}
.df-approval-history li li b{font-weight:600;color:var(--ink)}
.df-approval-history p,.df-approval-empty{margin:9px 0 0;color:var(--muted);font-size:13px}
@media(prefers-reduced-motion:reduce){.df-toc[data-expanded=false] a::before{transition:none}}
@media(min-width:1280px){.am-doc-layout{margin-left:72px;margin-right:248px}
body:has(.df-toc[data-expanded=true]) .am-doc-layout{margin-left:260px}
.df-toc[data-expanded=true]{width:220px}
.df-approval-panel{width:224px}}
@media(max-width:1279px){.df-toc{display:none}
.df-approval-panel{position:static;width:auto;max-height:none;margin:12px var(--inset) 0;padding:14px 0;border:0;border-bottom:1px solid var(--rule)}
.df-approval-panel h2{margin-bottom:10px}
.df-approval-panel .df-meta{display:flex;gap:5px 14px;align-items:center;margin-bottom:12px;padding-bottom:0;border:0}
.df-approval-panel .df-actions{flex-direction:row;align-items:center}
.df-approval-history{margin-top:16px;padding-top:14px}
.am-doc-layout{margin:0}}
.am-toc{display:none!important}
.am-panel:not(:is(#panel-A,#panel-B,#panel-C,#panel-D,#panel-E)) .am-panel-id{display:none}
.df-wait{display:inline-flex;align-items:center;gap:8px;font:13px/1.4 var(--sans);color:var(--muted);max-width:46%}
.df-wait::before{background:#809087}
.df-wait[data-on]::before{background:#468253}
.df-stages table{table-layout:fixed}
.am-md .df-stages th,.am-md .df-stages td{padding:0 4px 2px;min-width:0;border:0;font:14px/1.45 var(--sans);color:var(--muted)}
.df-stages th{position:relative}
.df-stages th::before{content:"";position:relative;z-index:1;display:block;width:9px;height:9px;border-radius:50%;background:var(--canvas);border:2px solid #a8b7a8;margin:0 0 8px}
.df-stages th:has(strong)::before{background:var(--green);border-color:var(--green)}
.df-stages th:not(:last-child)::after{content:"";position:absolute;top:6px;left:20px;right:3px;height:1px;background:var(--rule)}
.df-stages td strong{font-size:12px;color:var(--green)}
.df-stages{margin-bottom:14px}
.df-decision{border:1px solid #cbd4c3;background:var(--paper);border-radius:9px;padding:18px 24px}
.df-decision h3{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px;font:600 19px/1.5 var(--sans)}
.df-decision .am-ask{margin:0;padding:0;border:0;background:transparent}
.df-decision .am-ask+.am-ask{margin-top:20px}
.am-ask-q{margin-bottom:14px;font:600 19px/1.5 var(--sans);color:var(--ink)}
.am-ask-opt{align-items:center;border:1px solid var(--rule);border-radius:5px;background:white;padding:11px 14px;margin:7px 0 0}
.am-ask-opt:has(:checked){background:#ebf1e3;border-color:#8ba77f}
.am-ask-opt:hover{border-color:#91a48c}
.am-ask-opt input{top:0;width:16px;height:16px}
.am-ask-body{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
.am-ask-tag{background:#dbe7cf;color:var(--green);padding:1px 8px;border:0;border-radius:4px}
.df-dlg{width:min(90%,680px);max-height:85dvh;overflow:auto;padding:24px;border:1px solid var(--rule);border-radius:12px;background:var(--paper);color:var(--ink);font:15px/1.55 var(--sans)}
.df-dlg::backdrop{background:rgb(22 44 33/.44)}
.df-dlg h3{font:600 24px var(--serif);margin:0 0 8px}
.df-dlg p,.df-dlg dt,.df-dlg small{color:var(--muted)}
.df-dlg label,.df-dlg li{display:block;padding:10px 0;border-top:1px solid var(--rule);overflow-wrap:anywhere}
.df-dlg ol{padding:0}
.df-dlg input{accent-color:var(--green)}
.df-dlg dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px}
.df-dlg dd{margin:0}
.df-dlg menu{display:flex;justify-content:flex-end;gap:8px;padding:12px 0 0;margin:0;border-top:1px solid var(--rule)}
.df-note{position:fixed;inset:auto;margin:0;box-sizing:border-box;width:min(440px,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:auto;padding:16px 18px 12px;border:0;border-radius:16px;background:#fff;color:#262626;box-shadow:0 8px 32px rgb(0 0 0/.16),0 1px 5px rgb(0 0 0/.12);font:15px/1.5 var(--sans)}
.df-note blockquote{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:0 0 10px;padding:0 0 0 12px;border-left:2px solid #d2d2d2;color:#626262;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.5}
.df-note textarea{display:block;box-sizing:border-box;width:100%;min-height:52px;max-height:180px;margin:0;padding:6px 2px;border:0;border-radius:4px;background:white;color:#262626;font:inherit;resize:vertical}
.df-note textarea::placeholder{color:#737373}
.df-note textarea:focus-visible{outline:1px solid #8da4b2;outline-offset:2px}
.df-note menu{display:flex;justify-content:flex-end;gap:8px;margin:8px 0 0;padding:0}
.df-note button{min-height:32px;padding:5px 10px;border:0;border-radius:5px;background:transparent;color:#5d5d5d;font:500 13px/1.4 var(--sans);cursor:pointer}
.df-note button:hover{background:#f1f1f1}
.df-note button[data-fb=note-save]{background:#eef2ed;color:var(--green)}
.df-note button[data-fb=note-save]:hover{background:#e1e9de}
.df-note .df-err{margin:6px 0;color:#a02d24;font-size:13px}
.df-note .df-err:empty{display:none}
::highlight(df-quote){background:#b7d7ff;color:#172b3b}
.df-fbl{border-color:#484848;border-radius:16px;background:#252525;color:#f5f5f5;box-shadow:0 20px 60px rgb(0 0 0/.32)}
.df-fbl h3{color:#fff;font-family:var(--sans)}
.df-fbl p,.df-fbl small{color:#b8b8b8}
.df-fbl li{border-color:#454545}
.df-dlg blockquote{padding:10px 12px;margin:0 0 12px;background:var(--fill);max-height:160px;overflow:auto}
.df-dlg textarea{width:100%;min-height:120px;padding:12px;border:1px solid var(--rule);background:white;color:var(--ink);border-radius:5px;font:inherit;resize:vertical}
.df-dlg li p,.df-dlg blockquote{white-space:pre-wrap;overflow-wrap:anywhere}
.df-fbl menu{border-color:#454545}
.df-fbl menu button[data-fb=list-close]{border-color:#555;background:transparent;color:#c9c9c9}
.df-fbl menu button[data-fb=send]{border-color:#91b485;background:#91b485;color:#182317}
@media(max-width:700px){.df-heading{grid-template-columns:1fr;gap:6px;padding:8px 0}
.df-actions{justify-content:flex-start;max-width:none}
.df-approval{display:flex;align-items:center;gap:10px}
.df-bar button[data-df],.df-approval-panel button[data-df]{padding:6px 12px}
.df-title h1{font-size:24px}
.df-meta{margin-top:3px}
.df-decision{padding:14px}
.am-panel-head{flex-wrap:wrap}
.df-wait{max-width:100%}
.df-approval-panel{margin-top:6px;padding:10px 0}
.df-approval-panel .df-actions{align-items:flex-start;gap:8px}
.am-md .df-stages th,.am-md .df-stages td{font-size:12px}
.df-dlg{padding:16px}}
@media print{.df-bar{position:static;max-height:none}
.df-bar .df-mast,.df-heading>a,.df-actions,.df-toc,.df-note,.df-wait{display:none!important}
body{padding:0}
.am-doc-layout{margin:0}}
`;
