# 2027-01-01 查找、替换与键盘细节检查

## 范围与版本

承接 v1.1.28，检查查找/替换、工作区搜索、输入法按键避让、焦点及保存边界。四个独立修复各自在专项验证通过后立即升补丁，当前 package/lock 为 **1.1.32**。保留从 1.1.0 起的累计工作树；未提交、推送或发布，未替换生产安装。

## 红/绿证据

| 版本 | 已复现问题 | 最小修复与专项 |
| --- | --- | --- |
| 1.1.29 | React 查找/替换 keydown 未检查 nativeEvent.isComposing；受控候选 Enter 被 preventDefault 并进入查找/替换分支。 | 共用 `lib/ime-key-event.js` 检查原生 composition、合成事件及 229 兼容信号。txt/md 覆盖 Enter、Shift+Enter、Escape、不跳转/关闭/修改/dirty，普通快捷键继续有效。 |
| 1.1.30 | 全局搜索候选方向键被当作结果导航；同一分支也消费 Enter/Escape。 | 全局搜索入口同样避让 composition。三条真实工作区结果，覆盖选词期间方向键/确认/取消不移动、不激活文件、不清查询、不抢焦点，以及正常方向键/Enter/Escape。 |
| 1.1.31 | 原28实际包中，刚打开 md、不在正文输入，直接从替换框替换：ProseMirror 已变化，8秒后仍未标记 dirty。 | 外部真实编辑通过 `dispatchUserTransaction` 显式调用 markUserEdit、dispatch 和 pending dirty/reconcile；禁止只靠聚焦或伪造 DOM input 进入编辑通道。方法拒绝已销毁、只读或非文档变更事务。txt/md 替换、计数、精确磁盘及冷重开通过。 |
| 1.1.32 | 富文本替换一次后强制 view.focus，第二个 Enter 落到正文而非继续替换。 | 只有命令发起时编辑器本就持有焦点才恢复正文焦点；保留查找栏输入框/按钮。连续 Enter、Shift+Enter、实际点击后的按钮焦点和 Space 继续替换均覆盖。 |

原始日志位于系统 TEMP：`qtext-details-find-red.log`、`qtext-details-global-red.log`、`qtext-details-replace-intent28-red.log`、`qtext-details32-focus-red.log`；逐项绿日志为 `qtext-details29-find.log`、`qtext-details30-global.log`、`qtext-details31-intent.log`、`qtext-details32-focus.log`。原28回归使用 HM_TEST_APP_EXE 指向当时的实际 unpacked 包，不把改焦点之后才出现的现象误判为旧包缺陷。

原28输入 trace（如 TEMP/qtext-input-trace-38136.jsonl）记录到三次 docChanged 替换事务，却未出现对应源码发布；原逻辑以 hasRecentUserEdit 门控，替换框事件不在编辑器 DOM 内。没有关闭内容校验，也没有把强制聚焦、全局 dirty 或直接覆盖源文本当作修复。当前事务仍由既有 source reprint/validator 发布，强制保存仍序列化 live doc。

## 新回归入口

`npm run test:search-interactions-ui` 顺序执行：

1. `test-search-ime-keys-ui.mjs`：txt/md 查找与替换。
2. 同脚本 `--global`：实际工作区搜索。
3. `test-replace-focus-ui.mjs`：连续替换、计数、dirty、精确保存、完全退出后重开。
4. `test-replace-command-boundaries-ui.mjs`：相同文字替换回到 clean；替换后立即关闭/取消；精确结构化源码往返（strong、紧凑列表、表格）；一次 undo 恢复原文与 clean；阅读模式隐藏替换；原生按钮点击/Space；立即保存并关闭及冷重开。

`test-replace-focus-ui.mjs --refocus` 是隔离 dirty/持久化问题的诊断模式，每次主动重聚焦替换框，不以此模式证明连续替换焦点已修复；正式回归入口不带它。

全部应用测试使用 launchBuiltElectron 默认后台、独立 profile、argv `--qtext-input-trace`，布局相关测试启用 hidden frames。文本逐字符提交，普通快捷键用 raw key events。输入法专项是**受控 composition 标记/229 事件测试**，不是实际 Windows 中文输入法人工认证；不将逐字中文提交冒充真实选词流程。

## 教程校对

- 更新 `guide/productivity/find-and-replace.md` 的输入法避让、Enter/Shift+Enter、焦点及未保存行为。
- 校正 `guide/productivity/outline.md` 的历史矛盾：当前代码明确保留左右两套大纲同时可用，打开左侧大纲不会隐藏右侧圆点；仅修正文档，不更改产品行为。
- 保留公开教程版本与截图基线；未添加或伪装新安装截图。

## 收口状态

当前源码已经通过：

- `npm run build` 与 `npm run build:mobile`；移动端保留既有大 chunk 警告，不代表手机真机验收。
- `npm run test:core`、`npm run guide:check`、`git diff --check`（既有 CRLF 提示非失败）。
- 12组 UI 套件 / 15次独立脚本调用：新查找交互4项、find-open 模式切换、原全局搜索、完整阅读模式、源码重印192/192、新文档源码保真、未保存关闭、首次另存为、workspace chrome、workspace polish、悬浮大纲样式及大纲导航。
- 当前悬浮大纲仍为7个重算列表项；宽窄窗口、浅深色及减少效果回归通过。没有重跑324,673项格式组合，不把旧结果当成本轮新验证。

最终构建日志位于 TEMP/qtext-final32-{build,mobile,core,guide,search-interactions,find-switch,global-search,reading,source-reprint,new-source-fidelity,unsaved-close,first-save,workspace-chrome,workspace-polish,floating-outline,outline-navigation}.log。

本地打包 `electron-builder --win nsis --x64 --publish never` 已完成：

- `dist/QText Setup 1.1.32.exe`：157,330,215 bytes，未签名；安装器 FileVersion/ProductVersion 均为1.1.32。
- `dist/win-unpacked/QText.exe`：FileVersion1.1.32、ProductVersion1.1.32.0；ASAR package.version1.1.32。
- 421个标准 out 文件与 ASAR（含解包 worker）逐字节一致；isImeKeyEvent、dispatchUserTransaction、editorHadFocus 标记存在。验证器第一次错误地给 Windows asar 传入 POSIX 分隔符，改用原生路径后全部通过；这是验证脚本路径问题，不是缺失打包文件，不消耗产品补丁。
- HM_TEST_APP_EXE 指向实际32 unpacked EXE，独立 profile、默认后台、argv trace 实跑7项通过：查找/替换输入法按键、全局搜索输入法按键、连续替换焦点、替换命令边界、未保存关闭、首次另存为、悬浮大纲样式。日志 TEMP/qtext-package32-{search,unsaved,first-save,floating}.log。
- 未覆盖 E:\QTEXT 生产安装，未提交、推送或发布；旧安装器保留。dist/win-unpacked 已是32，不可再充当28基线。

## 未覆盖的边界

本轮没有重测长文性能，没有修复或关闭旧审计记录中的回切/输入长任务。没有进行 macOS/Linux 实机、移动真机或真实 OS 输入法验收；mobile build 只是共享 renderer 构建验证。
