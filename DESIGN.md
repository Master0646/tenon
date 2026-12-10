---
name: Tenon 审查台
description: 灰色台面上的一张校样纸。人在页边拍板、写批注，在付印栏签下这一版。
colors:
  red: "#d2232a"
  red-ink: "#b01d23"
  red-bg: "#f9e3e1"
  quote-pink: "#f5c6c2"
  blue: "#2f5ba8"
  blue-bg: "#e7edf7"
  focus-on-ink: "#9db8e6"
  mark-red: "#e0474d"
  desk: "#e4e3de"
  sheet: "#f7f7f4"
  slip: "#fdfdfb"
  white: "#ffffff"
  wash: "#efeee9"
  rule: "#cfcec7"
  rule-2: "#e3e2dc"
  pencil-grey: "#8f8e87"
  ink: "#1a1a1a"
  ink-2: "#4f4f49"
  ink-3: "#66665f"
  masthead-fg: "#f2f2ee"
  ok: "#2e6b3f"
  ok-bg: "#e3eee4"
  warn: "#8a5a00"
  warn-bg: "#f6ecd3"
  waiting-green: "#5fcf86"
typography:
  display:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.3
  headline:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.4
  title:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif"
    fontSize: "16.5px"
    fontWeight: 400
    lineHeight: 1.85
  ui:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  ui-sm:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.45
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
  version:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.04em"
  sign:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.12em"
  action:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.3
  small-action:
    fontFamily: "PingFang SC, Hiragino Sans GB, Microsoft YaHei, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  none: "0px"
  sm: "2px"
  dot: "50%"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "20px"
  rail-x: "22px"
  gutter: "28px"
  section: "44px"
  sheet-x: "64px"
  bar-h: "48px"
  nav-h: "44px"
components:
  button-approve:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    typography: "{typography.sign}"
    rounded: "{rounded.sm}"
    padding: "13px 16px"
    width: "100%"
  button-approve-hover:
    backgroundColor: "{colors.red-ink}"
  button-enter-review:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    typography: "{typography.action}"
    rounded: "{rounded.sm}"
    padding: "11px 20px"
  button-enter-review-hover:
    backgroundColor: "{colors.red-ink}"
  button-secondary:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.sm}"
    padding: "11px 16px"
    width: "100%"
  button-secondary-hover:
    backgroundColor: "{colors.wash}"
  button-archive-armed:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
  button-note-save:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.small-action}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
    height: "34px"
  button-note-cancel:
    textColor: "{colors.ink-2}"
    typography: "{typography.small-action}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
    height: "34px"
  button-refresh:
    backgroundColor: "{colors.red}"
    textColor: "{colors.white}"
    typography: "{typography.small-action}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  masthead:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.masthead-fg}"
    typography: "{typography.ui-sm}"
    padding: "0 20px"
    height: "48px"
  sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "44px 64px 64px"
    width: "860px"
  margin-rail:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.ui-sm}"
    rounded: "{rounded.none}"
    padding: "18px 22px"
    width: "340px"
  page-nav:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink-2}"
    typography: "{typography.ui-sm}"
    height: "44px"
  decision-option:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.ink}"
    typography: "{typography.ui-sm}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
  recommend-tag:
    textColor: "{colors.blue}"
    typography: "{typography.small-action}"
  note-composer:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.ink}"
    typography: "{typography.ui-sm}"
    rounded: "{rounded.sm}"
    padding: "14px 16px 12px"
    width: "420px"
  input-note:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.ui-sm}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
    height: "64px"
  note-card:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.ink}"
    typography: "{typography.ui-sm}"
    rounded: "{rounded.none}"
    padding: "10px 12px 8px"
  sign-stamp:
    backgroundColor: "{colors.slip}"
    textColor: "{colors.red}"
    rounded: "{rounded.sm}"
    padding: "12px 14px 14px"
  seal:
    textColor: "{colors.red}"
    padding: "5px 12px"
---

# Design System: Tenon 审查台

## Overview

**Creative North Star: "签字付印的校样（The Signed Proof）"**

批准就是签字付印。审查台的每一页都是灰色台面上的一张冷白校样纸：Agent 写的方案印在纸上，人拿着校对红笔在页边批注、在待拍板的纸条上勾选，最后在付印栏里签下这一版。页面不像仪表盘，像一张摊在桌上、等人签字的印刷校样。三类页面共用这张纸：审查台首页（变更总览）、变更审查页（审查台内的工作台与 `tenon render` 离线页）、已归档只读页。

密度中等偏松。正文按书籍排：宋体、行高 1.85、宽留白。界面文字用黑体，ID、哈希和计数用等宽字体。整张纸只有一种强调色，就是校对红，它只出现在"轮到人"和"人留下的痕迹"上。Agent 的进度、表格、导航都用墨色和灰阶，人一扫就能看出哪里需要自己。页面完全离线，所以只用系统字体，没有图片，插画只有标志和校对记号"‸"。

明确拒绝的排法是"左目录 + 中文档 + 右信息栏"三处分散、要来回滚的仪表盘。宽屏只有两栏：校样纸和页边栏。窄屏收成一列，签字栏吸在视口底部。

**Key Characteristics:**
- 台面与纸两层：灰台面（desk）上放一张带轻投影的校样纸（sheet），纸内全部平面，靠细线分层。
- 一支红笔：校对红只标人的回合、人的批注和签字；Agent 在做的事一律用墨色。
- 一支蓝铅笔：编辑蓝只给推荐项、链接和键盘焦点。
- 三种字：宋体是被审的原文，黑体是工具说的话，等宽是标识符。
- 签名交互：选中原文写批注，正文里红线标出原文，悬停页边批注时一条直角红引线连回原文所在行。
- 界面文案全部是简体中文。

## Colors

色板是一张印刷校样：暖灰台面、冷白纸、墨黑字，加一支校对红笔和一支编辑蓝铅笔；其余颜色只用于语义状态。

### Primary
- **校对红 Proof Red**（red，#D2232A）：人的笔。标出轮到人的地方（"轮到你"、"待你批准"、要你做什么前的"‸"）、人留下的痕迹（原文红下划线与红底、批注卡悬停边框、引线、批注框顶边），以及签字动作（付印签章边框、"批准此版本"、"进入审查"、已批准印章、二次确认后的归档按钮、"有新进展，点此刷新"）。
- **红墨 Red Ink**（red-ink，#B01D23）：红色按钮的悬停态；错误提示文字（`df-msg` 错误、批注框错误、验收矩阵里"缺证据""无效"）；印章里的日期与批准人。
- **校红底 Red Wash**（red-bg，#F9E3E1）：进度行里"轮到人"那一站的光晕、错误提示框底色、批注卡"删除"按钮的悬停底。
- **引文粉 Quote Pink**（quote-pink，#F5C6C2）：文字选区（`::selection`）和正在写批注的那段原文的高亮，两者同色，选中即"已拾起这段原文"。
- **标志红 Mark Red**（mark-red，#E0474D）：只属于榫卯标志的红色一角，以及顶栏"Tenon"字样悬停时的下划线。不要拿它做界面强调色。

### Secondary
- **编辑蓝 Editor Blue**（blue，#2F5BA8）：编辑的铅笔。只用于待拍板选项上的"建议"、正文链接、全局键盘焦点环（2px 实线，偏移 2px），以及可折叠标题（面板头、"已归档"）悬停时的文字色。
- **蓝底 Blue Wash**（blue-bg，#E7EDF7）：渲染器内部的强调底色（代码行高亮等），由 am 渲染器读取。
- **墨底焦点蓝 Focus on Ink**（focus-on-ink，#9DB8E6）：深色顶栏里的焦点环颜色，因为编辑蓝在墨黑底上看不清。

### Neutral
- **台面灰 Desk**（desk，#E4E3DE）：页面背景，也是滚动条轨道色。纸放在它上面。
- **校样白 Sheet**（sheet，#F7F7F4）：校样纸与页边栏的底色；窄屏下整个页面都是这个颜色。
- **纸条白 Slip**（slip，#FDFDFB）：纸上再放的小纸条，比纸略白一档：待拍板选项、批注卡、批注框、付印签章、次级按钮。
- **纯白 White**（white，#FFFFFF）：红色和墨色按钮上的文字，批注输入框的底。
- **压痕灰 Wash**（wash，#EFEEE9）：悬停与按下的底（表格行、页内导航、次级按钮），也是代码块与提示框的底。
- **线 Rule**（rule，#CFCEC7）：控件描边（选项、批注卡、输入框）、表头下线、进度行底线、页内导航下沿。
- **细线 Rule 2**（rule-2，#E3E2DC）：行与行之间的分隔线、页边栏各块之间的分隔线、进度行当前站的墨色光晕。
- **铅笔灰 Pencil Grey**（pencil-grey，#8F8E87）：进度行未到站点的空心圆圈、选项悬停描边。
- **墨 Ink**（ink，#1A1A1A）：正文、标题、顶栏底色、章节起首的 1px 粗线、已选选项的双线描边、"保存批注"按钮。
- **次墨 Ink 2**（ink-2，#4F4F49）：次要正文、Agent 工作节点、表头之外的说明。
- **淡墨 Ink 3**（ink-3，#66665F）：标签、时间、ID、提示文字。在 sheet 上仍有足够对比度，可以承载可读信息。
- **顶栏字 Masthead Fg**（masthead-fg，#F2F2EE）：墨黑顶栏上的文字与描边按钮文字。

### Semantic
- **通过绿 OK**（ok / ok-bg，#2E6B3F / #E3EEE4）：验收矩阵"有效"、页内导航上"与上次批准相同"的小圆点、成功提示框。
- **待查黄 Warn**（warn / warn-bg，#8A5A00 / #F6ECD3）：验收矩阵"已过期"、首页"久未活动"提示、警告提示框。
- **等待绿 Waiting Green**（waiting-green，#5FCF86）：只用于顶栏"Agent 正在等待"前的小圆点和它的光晕。

### Named Rules
**The Proof Red Rule.** 校对红是人的笔：只标人的回合、人留下的批注痕迹和签字动作，错误提示用红墨。Agent 正在做的事和装饰都不用红。进度行的当前一站只有在轮到人（"待你…"）时才变红，Agent 在做时用墨色。现有唯一的例外是页内导航当前项的 2px 红色下划线；保留现状，但不要把这种用法推广到别的导航。

**The Editor's Pencil Rule.** 编辑蓝只做三件事：推荐、链接、焦点。它从不做按钮底色，也不表示状态。

**The Agent in Ink Rule.** Agent 的进度只用墨色与灰阶：工作节点的圆点是次墨，任务进度格做完的涂墨、没做的是线色，走过的站是实心墨点。人一眼看到的红色，必然是要他处理的东西。

## Typography

**Display Font:** PingFang SC（后备 Hiragino Sans GB、Microsoft YaHei、系统无衬线）
**Body Font:** Songti SC（后备 STSong、Noto Serif CJK SC、Source Han Serif SC、serif）
**Label/Mono Font:** ui-monospace（后备 SF Mono、Menlo、Consolas）

**Character:** 宋体排正文，像印出来的校样，读起来慢而准；黑体做标题和一切界面，像编辑在页边写的批示。等宽字只给机器生成的标识符，让变更 ID 和版本哈希一眼可辨、逐字可核。

### Hierarchy
- **Display**（700，clamp(28px, 3.4vw, 40px)，行高 1.25）：首页标题直接说轮到人处理几个变更（数字用 mono 红字），"变更总览"降为其上方的小标签。审查页与离线页的方案标题用同样的字重，字号为 clamp(24px, 2.6vw, 32px)、行高 1.32，`text-wrap: balance`；窄屏首页标题降到 26px。
- **Headline**（700，20px，行高 1.4）：校样纸上的面板标题（方案要点、验收矩阵…）、首页"轮到你"纸条上的变更标题（行高 1.45）。面板标题括号里的计数改成 13px 淡墨小字。
- **Title**（700，15px，行高 1.4）：页边栏各块标题（要你做什么、待你拍板、批注）、正文小标题 h3/h4（行高 1.5）。首页分区标题（轮到你、Agent 进行中、已归档）用 700 17px，下方压一条 1px 墨线。
- **Body**（400，16.5px，行高 1.85，宋体）：被审原文的段落与列表。窄屏（≤760px）降到 16px、行高 1.8。批注卡和批注框里引用的原文也用宋体（14px，行高 1.65），因为它们是从校样上摘下来的字。
- **UI**（400，15px，行高 1.6）：页面默认字。页边栏、选项、批注卡、表格用 UI-sm（14px，行高 1.6）。
- **Label**（500，13px，行高 1.45）：进度行站名、表头（12.5px）、提示、时间、面板头的"展开/收起"。
- **Mono**（400，12.5px，行高 1.5）：变更 ID、表格里的数字（13.5px）、面板字母 A–E（600 13px）、批准记录里的时间。付印栏里的版本号是 **Version**（600，14px，字距 0.04em，墨色），整页最显眼的等宽字。
- **Sign / Action**：批准按钮 700 16px、字距 0.12em，像盖章的字；"进入审查"700 15px、字距 0.06em；次级按钮 700 15px 不加字距；批注框按钮与刷新提示 600 13px。

### Named Rules
**The Three Hands Rule.** 宋体是被审的原文，黑体是工具说的话，等宽是标识符。不要把界面文字排成宋体，也不要把原文引用排成黑体。

**The System Fonts Only Rule.** 页面完全离线，按 CSP 只放行登记过的脚本，所以只用系统字体栈，不加载任何网络字体。中文字体排在栈首（PingFang SC、Songti SC），保证中文先命中。

## Layout

**台面与纸。** 所有页面的背景是台面灰，内容放在一张居中的校样纸上。顶栏是 48px（bar-h）高的墨黑条，审查页和首页里吸顶，离线页和已归档页固定在顶部、正文让出同样高度。

**审查页，宽屏（≥1100px）。** 台面排成两栏网格：860px 的校样纸加 340px 的页边栏，栏间距 28px，台面内边距 28px 24px 72px，整体居中。纸的内边距 44px 64px 64px。页边栏吸顶（距顶栏 28px），最大高度为视口减去顶栏再减 48px，自身滚动；付印栏吸在页边栏底部，所以签字按钮始终可见。页边栏从上到下依次是：要你做什么、待拍板、批注、付印栏、批准记录，每块 18px 22px 内边距，之间用细线分隔。

**页内导航。** 方案标题和进度行下面是 44px（nav-h）高的页内导航，吸在顶栏下方，左右出血到纸边，下沿一条线。面板名缩成两字（要点、验收、规范、任务、文件），当前面板下面有 2px 下划线。滚动定位留出顶栏、导航和 20px 的余量。

**面板。** 每个面板以 1px 墨线起首，面板之间 44px。面板字母 A–E 悬在纸的左侧留白里（向左偏出 40px），正文对齐不受影响。

**窄屏（<1100px）。** 两栏收成一列，台面整体变成纸色，不再有投影。顺序是：标题与进度行 → 要你做什么 → 待拍板 → 批注 → 页内导航 → 正文 → 付印栏 → 批准记录。待拍板事项收成一行"问题 → 已选项"，后面一个"改选"按钮，点了才展开选项，让方案要点进入首屏。付印栏吸在视口底部，上沿带向上的阴影，签章排成横向两栏（左边版本号，右边按钮，按钮最小宽 8.5em），并让出 iOS 安全区。正文左侧仍留 62px，给悬挂的面板字母。没有批注时，批注块隐藏，改在"要你做什么"下给一行提示。

**手机（≤760px）。** 纸贴满屏幕边缘，左右 20px 内边距，没有投影和外边距；面板字母回到行内；签章标题隐藏，版本号竖排两行；进度行站名缩短（"验证与证据"只留"验证"），各站下面的说明行隐藏。顶栏在 ≤640px 时收紧间距，并隐藏面包屑的最后一段。

**首页。** 校样纸最大 1060px，内边距 44px 56px 56px。"轮到你"的每张纸条是两栏网格（左：标题、ID、节点；右：进入审查按钮），上下 20px。Agent 进行中是四列表格（变更 46%、工作节点 26%、任务进度、最后活动），整行可点。≤760px 时纸贴边，表格每行改成两栏网格，表头只给读屏器。

**离线页与已归档页。** 只有一张居中的纸，最宽 920px，内边距 52px 64px 64px，没有页边栏。

**打印。** 台面变白，纸去掉投影，顶栏、导航、页边栏、批注框、引线全部隐藏，折叠的面板全部展开。

**节奏。** 常用间距是 6、10、16、20、28、44、64px：6px 用于列表项和选项之间，10px 用于卡片之间和控件内边距，16px 用于面板内首段，20px 用于纸条和窄屏边距，28px 是台面间距，44px 是面板之间，64px 是纸的左右留白。

## Elevation & Depth

只有两层：台面和纸。纸（校样纸、页边栏、首页纸）用一道很轻的 lift 投影浮在台面上；纸内部完全平面，层次全靠细线（1px 墨线起首一节，细线分隔行）和纸条比纸略白的色差。只有临时浮在纸面之上的东西才有更重的阴影：写批注的浮层、首页的刷新提示，以及窄屏吸底的付印栏（阴影朝上）。

### Shadow Vocabulary
- **Lift**（`box-shadow: 0 1px 0 rgb(0 0 0/.05), 0 10px 30px -8px rgb(40 38 30/.18)`）：校样纸、页边栏、首页纸。≤760px 时去掉。
- **Note Float**（`box-shadow: 0 14px 36px -10px rgb(30 28 20/.35)`）：写批注浮层。
- **Sign Dock**（`box-shadow: 0 -8px 24px -12px rgb(30 28 20/.28)`）：窄屏吸在视口底部的付印栏。
- **Refresh Pill**（`box-shadow: 0 8px 24px -6px rgb(0 0 0/.35)`）：首页顶栏下方居中浮出的"有新进展，点此刷新"。

状态环不是投影：已选选项用 `inset 0 0 0 1px` 墨色把描边加成双线；激活的批注卡用 `0 0 0 1px` 红色把描边加粗；进度行当前站用 3px 光晕（墨色时用细线色，轮到人时用校红底）。

### Named Rules
**The Paper on the Desk Rule.** 只有纸会浮起来。纸里面不放卡片、不加阴影；要分层就画一条线。

## Shapes

形状语言是印刷品：纸是直角，控件是 2px 微圆角，圆形只留给"点"。

- **直角（0px）：** 校样纸、页边栏、面板、批注卡。纸和纸条不圆角。
- **微圆角（2px）：** 所有可以按、可以选、可以输入的东西：按钮、待拍板选项、批注输入框、批注浮层、付印签章、行内代码与代码块、提示框。整个系统没有大于 2px 的圆角。
- **圆点（50%）：** 进度行的站点（9px 空心、11px 当前）、工作节点圆点（8px）、等待指示灯（7px）、批注引线末端的 3px 半径圆点。
- **线：** 章节以 1px 墨线开头，行之间是 1px 细线；页内导航当前项是 2px 红色下划线；付印签章是 1.5px 红框，已批准印章是 2px 红框；批注浮层顶边是 2px 红线。
- **校对记号"‸"：** 12px 的 SVG 折线（描边 1.8，圆角连接），永远是红色，只出现在"轮到你"、"要你做什么"（轮到人时）和"写批注"前面。
- **折叠箭头：** 7–8px 的 L 形描边（1.5px）旋转而成，不用字形图标。
- **任务进度格：** 10×4px 的直角小条，最多 12 格。

## Components

### Buttons
付印风格：实色、直、字重高，签字类按钮加大字距，像盖上去的章。
- **Shape:** 微圆角（2px）。
- **Primary（批准此版本）：** 校对红底、白字，700 16px、字距 0.12em，内边距 13px 16px，宽度占满签章。悬停换红墨。
- **Primary（进入审查）：** 首页纸条右侧。校对红底、白字，700 15px、字距 0.06em，内边距 11px 20px，后面跟一个 14px 的描边箭头；悬停换红墨，箭头向右移 3px（0.2s，`cubic-bezier(.2,.8,.2,1)`）。
- **Secondary（发送批注 / 验收并归档）：** 纸条白底、墨字、1px 墨框，700 15px，内边距 11px 16px，宽度占满；悬停换压痕灰底。"发送 N 条批注"只在有未发送批注时出现。
- **Armed（再点一次确认归档）：** 第一次点"验收并归档"后，按钮变成校对红底、白字，文案换成"再点一次确认归档"，下面一行说明归档会做什么。第二次点才执行。
- **Note buttons：** 批注浮层里，"取消"是透明底、线色框、次墨字；"保存批注"是墨底白字，悬停加深。两者最小高 34px，600 13px。
- **Masthead button：** 离线页顶栏右侧的"批注"是墨底上的描边按钮（1px 深灰框，透明底，顶栏字色，高 32px），悬停框变亮。
- **Disabled：** 提交中所有操作按钮透明度 0.55，光标为进行中。
- **Focus：** 全局 2px 编辑蓝焦点环，偏移 2px；顶栏内改用墨底焦点蓝。

### Decision Options（待拍板）
纸上的一张张小纸条，选中的那张描双线。
- **Style:** 纸条白底，1px 线色框，2px 圆角，内边距 10px 12px，选项之间 6px；左侧 15px 单选框，强调色为墨。
- **State:** 悬停时框变铅笔灰；选中时框变墨色并内加 1px 墨线（看起来是 2px 墨框）。推荐项右侧（或下方）有蓝色"建议"小字（600 12px），页面打开时默认选中推荐项。
- **Collapsed (<1100px)：** 每题收成一行：次墨的问题，接"→ 已选项"（600），后面是带下划线的"改选"；点开后显示全部选项，按钮变成"收起"。没有选中项的题一开始就展开。

### Cards / Containers
- **校样纸 Sheet：** 校样白底，直角，lift 投影，内边距 44px 64px 64px（离线页与已归档页 52px 64px 64px，首页 44px 56px 56px）。
- **页边栏 Margin Rail：** 校样白底，直角，lift 投影，宽 340px；内部分块，每块 18px 22px，细线分隔；14px 黑体。
- **提示框 Callout：** 压痕灰底、线色框、2px 圆角，内边距 12px 16px；成功、警告、错误分别换语义底色与相应描边。
- **首页纸条 Slip：** 不加框，上下 20px，下方一条细线。标题 700 20px，悬停时出现红色下划线（偏移 5px）。下面是等宽 ID 与红色节点名（"待你批准"）。

### Inputs / Fields
- **Style（批注输入框）：** 白底，1px 线色框，2px 圆角，内边距 8px 10px，最小高 64px、最大高 200px，可纵向拉伸；占位文字为淡墨"写下你对这段的意见（⌘/Ctrl + Enter 保存）"。
- **Focus:** 2px 编辑蓝焦点环贴边（偏移 0），描边隐去。
- **Error:** 输入框下方一行红墨 13px 文字（如"写点意见再保存"），为空时不占位。

### Navigation
- **顶栏 Masthead：** 墨黑底，高 48px，左右 20px。左侧是榫卯标志加"Tenon"（700 19px，白），整块链接回首页，悬停时"Tenon"出现标志红下划线。随后是面包屑（灰字，链接略亮，最后一段白色、超长省略）。右侧是"Agent 正在等待 / 没有 Agent 在等待"（7px 圆点，等待时为等待绿加光晕）和红色的"有新进展，点此刷新"。页面只提示、不自动刷新；有未发送批注时拒绝刷新并说明原因。
- **页内导航 Page Nav：** 吸在顶栏下，高 44px，纸色底，下沿 1px 线。条目 500 14px 次墨，悬停压痕灰底；当前面板 700 墨色，下面 2px 红色下划线（Proof Red Rule 记下的唯一例外）。与上次批准相同的面板后面有一个 5px 的通过绿圆点。横向可滚动，隐藏滚动条，当前项自动滚进视野。
- **面板头 Fold：** A–E 面板默认折叠，标题右侧是 13px 淡墨的"展开/收起"和一个 L 形箭头；悬停标题变编辑蓝；可用键盘（Enter/空格）开合；从导航、锚点或批注跳转时自动展开；打印时全部展开。

### Progress Row（进度行）
方案 · 批准 · 实现 · 验证与证据 · 归档，五站一行，等分宽度。站点下面一条 1px 线色底线。未到的站是 9px 铅笔灰空心圈；走过的站是实心墨点，墨线连起来；当前一站是 11px 实心墨点加 3px 细线色光晕，站名墨色，下面一行 12.5px 的当前节点。**只有轮到人时，当前站和它下面的节点名才变成校对红，光晕换成校红底。**

### Agent Table（首页"Agent 进行中"）
表头 500 12.5px 淡墨，表头下一条线，行间细线，行悬停压痕灰，整行是一个链接（键盘焦点时整行出现蓝色焦点框）。工作节点是 8px 次墨圆点加 600 14px 名称、13px 原因。任务进度是等宽的"1 / 3"加一排 10×4px 进度格：做完的涂墨，没做的是线色。最后活动是相对时间，久未活动时加一行待查黄提示。"已归档"是一个折叠区，标题右侧有箭头，悬停变蓝，展开状态跟着浏览历史保留。

### Note Composer（写批注，签名交互）
在正文或待拍板事项里选中文字，松开鼠标（或松开 Shift）就弹出批注浮层。
- **Shape:** 纸条白底，1px 线色框加 2px 校对红顶边，2px 圆角，note float 投影，宽 min(420px, 视口 − 16px)，内边距 14px 16px 12px。
- **Content:** 红色"‸"加"写批注"（700 14px）；下面是被引用的原文，宋体 14px、最多两行、1.5px 红下划线（偏移 4px）；然后是输入框；右下角"取消""保存批注"。
- **Placement:** 优先放在选区上方 12px，放不下就放下方；距视口边至少 8px；跟随滚动、缩放与软键盘（visualViewport）重新定位。
- **原文标记：** 写批注期间，选中的原文用引文粉高亮（与选区同色）。保存后，原文在正文里一直带着 10% 透明度的校对红底和 2px 校对红下划线（偏移 4px）。⌘/Ctrl + Enter 保存。

### Note Cards & Leader Line（批注卡与引线，签名交互）
- **批注卡：** 页边栏"批注"块里的直角纸条：纸条白底、1px 线色框，内边距 10px 12px 8px，卡片之间 10px。顶部 12px 淡墨小字写着出处（面板字母加名称），接着是宋体的原文摘录（两行截断、红下划线），然后是批注正文；右上角一个小"删除"，悬停为校红底、红墨字。块标题旁显示"N 条未发送"。
- **激活：** 悬停或键盘聚焦一张卡片时，卡片描边变校对红并加 1px 红环；正文里那段原文的红底加深到 22%。
- **引线（≥1100px）：** 同时画一条 1.5px 的校对红直角引线：从卡片左沿（卡片顶下 20px）水平走到纸与页边栏之间空隙的正中，垂直走到原文最后一行的中线高度，再水平进入纸的右侧留白，停在纸右边缘内 20px 处，末端一个 3px 半径的红点。**引线不进正文**：校样上红线划过字是删除，划在字下又像下划线，原文由加深的红底标出。引线绘制用 0.4s `cubic-bezier(.16,1,.3,1)` 从卡片端画到原文端，滚动与缩放时跟随重画；原文不在视口内时不画；窄屏不画。
- **跳转：** 点击或回车一张卡片，正文滚到那段原文居中（在折叠面板里就先展开），然后画引线。新保存的批注在宽屏上会滚进页边栏可见区域（让出吸底的付印栏），引线停留约 1.8 秒；窄屏不跳走，只在付印栏提示"批注已保存，共 N 条未发送"。

### Sign Stamp（付印签章）
付印栏在页边栏底部（窄屏在视口底部），上方一条 1px 墨线。
- **待批准：** 一个 1.5px 校对红框、2px 圆角、纸条白底的签章，内边距 12px 14px 14px。第一行是签章题字"签字付印 · 签的就是这一版"（700 13px、字距 0.12em、校对红），第二行左边"批准绑定的版本"（13px 淡墨），右边 12 位版本哈希（Version 字样）；最下面是全宽的"批准此版本"。批准按钮永远和它绑定的版本号放在同一个框里。有未发送批注时拒绝批准并提示。
- **已批准：** 一枚 2px 校对红框的印章"已批准"（700 14px，字距 0.18em），旁边是红墨小字的批准时间与批准人；下面一句次墨说明接下来谁做什么。
- **消息行：** 付印栏底部一行 13px 状态文字（读屏器播报），错误时为红墨。
- **批准记录：** 付印栏下方的折叠块"批准记录（N）"，每条写时间、批准人、版本号和当时的拍板结论。

### Motion
整个系统只有两段有意的动画：批注引线的绘制（0.4s）和"进入审查"箭头的右移（0.2s）。另有不超过 0.2s 的状态过渡：选项与批注卡的描边颜色（0.15s）、折叠箭头的旋转（0.2s）。全部在 `prefers-reduced-motion: reduce` 下关闭；引线动画只在 `no-preference` 时启用。

## Do's and Don'ts

### Do:
- **Do** 把每一页都放在台面（desk）上的一张校样纸（sheet）上，纸用 lift 投影；≤760px 时纸贴边、去掉投影。
- **Do** 用红色"‸"和红色节点名标出轮到人的地方；Agent 正在做的事用墨色和次墨。
- **Do** 把"批准此版本"和它绑定的 12 位版本哈希放在同一个付印签章里，宽屏吸在页边栏底部，窄屏吸在视口底部。
- **Do** 被审原文用宋体 16.5px、行高 1.85；从原文摘下的引用也用宋体。界面文字用黑体，ID、哈希、计数用等宽。
- **Do** 用 1px 墨线开启一节、1px 细线分隔行，代替卡片和阴影。
- **Do** 控件统一 2px 圆角，纸和纸条保持直角。
- **Do** 窄屏把待拍板事项收成"问题 → 已选项"加"改选"，让方案要点进入首屏。
- **Do** 状态变化只在顶栏提示"有新进展，点此刷新"，人点了才刷新，并保留滚动位置和展开的面板。
- **Do** 让所有动画在 `prefers-reduced-motion: reduce` 下停止。
- **Do** 界面文案一律用简体中文。

### Don't:
- **Don't** 把页面排成"左目录 + 中文档 + 右信息栏"三处分散、要来回滚的仪表盘。宽屏只有校样纸和页边栏两栏。
- **Don't** 加载网络字体、外部图片或外部脚本；页面必须完全离线，脚本只按 CSP 哈希放行。
- **Don't** 把校对红用在 Agent 的进度或装饰上；Agent 在做时，进度行的当前站不能是红色。
- **Don't** 用编辑蓝做按钮底色或状态色；它只给推荐、链接和焦点。
- **Don't** 让批注引线穿过正文：它停在纸的右侧留白里，原文用加深的红底标出。
- **Don't** 用浏览器原生 `confirm()` 做确认；内嵌浏览器会屏蔽它。危险操作改成"同一个按钮点两次"，第一次变红并说明后果。
- **Don't** 在纸里面放带阴影的卡片，也不要用大于 2px 的圆角。
- **Don't** 把付印签章题字那种红色加字距的小标题挪去当其他区块的眉标；它只属于签章。
- **Don't** 用标志红（mark-red）做界面强调色；它只属于榫卯标志。
