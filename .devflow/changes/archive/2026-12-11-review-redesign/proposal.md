## 为什么

- 上一版只把右栏做成了对话，左边仍是校样纸风格，两边不像一个产品。
- 批准还是页边栏底部的一个大红按钮，和对话脱节；人希望在对话里回应 Agent 的批准请求。

## 改什么

- 样式令牌与外框：paperStyle、overviewStyle、workbenchStyle、archivedStyle 换成设计稿的令牌和组件（src/review-style.ts:23、src/review-style.ts:121、src/review-style.ts:209、src/review-style.ts:202）；渲染器正文的覆盖样式随之改（src/render.ts:460）。
- 外框与侧栏：首页和错误页的外框（src/review.ts:41）、常驻首页（src/review.ts:858）、已归档页顶栏（src/review.ts:186）、变更页顶栏（src/review.ts:701）加左侧栏与面包屑。
- 对话：批准印章改成收起的批准卡（src/review.ts:114）；对话末尾加批准卡或归档卡与状态胶囊，取代批准区和「轮到你」（src/review.ts:707-711）。
- 脚本：拍板选项从页边栏搬进批准卡（src/review.ts:203-209）；批准、归档按钮与快捷键沿用现有提交逻辑（src/review.ts:383-421）。

## 影响

- 所有审查台页面与 `tenon render` 离线页的外观都会变；用到旧类名的测试要跟着改。
- 接口、事件日志、批准记录、批注格式不变。

## 不做什么

- 不加搜索框（⌘K）、深色模式和设计稿里的标注工具。
- 不改拍板、批准、归档、批注的规则。
