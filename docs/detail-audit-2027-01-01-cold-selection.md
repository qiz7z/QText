# v1.1.40–1.1.41 首次拖选与内部图片拖动修复（2027-01-01）

## 范围

在 v1.1.39 累计工作树上继续，保留其他未提交修改。本轮独立产品修复为首次正文拖选丢失按下位置的文字；专项通过后立即将 package.json / package-lock.json 升至 v1.1.40。未修改源码校验、隐藏编辑器挂载合同或 heavy 文档门槛。

## 红测与根因

- 新增 `scripts/test-cold-drag-selection-ui.mjs`，沿用旧统计用例的 Range 边界坐标与 8 步鼠标协议，不预先聚焦、不偏移坐标、不改变 5 字预期。
- 修前实际选择“们去公园”，预期“我们去公园”；日志：`TEMP/qtext-cold-drag-red.log`。原 v1.1.39 构建重新验证后也失败，不能归因于新测试的统计实现。
- 启动已通过 argv 开启 `--qtext-input-trace`。修前 trace `TEMP/qtext-input-trace-16264.jsonl`：pointerdown 时 model 为文首 NodeSelection，原生浏览器没有 Range；第一次移动后锚点变成正文第 2 字，后续一直保留这个错误起点。没有发现源文损坏，本轮不是通过关闭保真校验解决选择问题。
- 本地已安装的 ProseMirror 1.44.4 `src/input.ts` 中，`isInSelection()` 遇到非空 model selection 且浏览器无 Range 返回 true；MouseDown 因可能拖动旧选区而跳过初始 `select(startPos)`。越过移动阈值后，第一次 `select()` 把移动后的位置登记为锚点。冷打开含 YAML 文档的初始 NodeSelection 正好触发该条件。相同 Chromium 下原生 contenteditable 对照没有漏字；恢复 model 对应的原生选区后产品路径也不再漏字。

## 修复

`components/editor-drag-select.js` 在正常正文 mousedown 的捕获阶段，仅当 model 选区非空且浏览器 Range 缺失时调用既有 `view.focus()`，在 ProseMirror 决定是否拖动旧选区前恢复原生选区。普通链接文字也走这一步，随后仍不接管链接的 drag/follow；按钮与输入框、CodeMirror、表格、图片保持各自交互。已有原生选区不触碰，Ctrl/Cmd/Shift/Alt、composition 等既有过滤不变。未改依赖或使用 MouseDown 私有对象修补产品逻辑。

## 已完成的专项

- 4 场景通过：冷打开正向、反向（起点在链接边界）、丢失浏览器选区后未聚焦/已聚焦。均精确选中 5 字并显示 `5 / 16 字符`；无 dirty、原始源码与磁盘字节不变。
- 完整旧 `test:text-stats-ui` 首次通过：正文鼠标/键盘、跨块、链接、代码、表格、源码、阅读模式、分屏及弹窗，5 篇仓库文档富/源码统计一致。原 5 字断言和几何均未放宽。
- `test-drag-select-ui.mjs` 仅更新测试工具：启用 Windows hidden frames，已提交文本改用 human-input 逐字提交；受控 composition 不宣称真实 OS 输入法验收。

## 文档与边界

同步 CHANGELOG、界面教程、手工清单与功能覆盖矩阵；不修改公开下载/教程版本、截图或部署。长文档回切/输入长任务属于上轮仍未关闭的独立性能项，本次拖选修复不声称将其解决，也不将旧性能结果充作本轮测速。
## v1.1.41：泛化回归发现的内部拖动结构丢失

### 证据与根因

完整拖选回归在“拖动图片”处暴露独立问题；从 1.1.39 安装器解出隔离的旧 app 后，完全相同脚本也失败（`TEMP/qtext39-baseline-drag-select-ui.log`），不是 40 的首次焦点修复引入。

后台测试必须截获 Chromium 原生拖放，再用相同的真实负载 dispatchDragEvent 完成 drop；单独 mouseMoved/mouseReleased 不足以可靠驱动隐藏窗口的 OS 拖放循环。仓库外探针记录的 `Input.dragIntercepted` 内容是图片 `data-pm-slice` HTML 与纯文本 `![图](p.svg)`，ProseMirror 的 `view.dragging.slice` 已存在。修前 `TEMP/qtext-native-drag-cdp-probe.log` 明确得到 `!\[图]\(p.svg)` 字面源文，图片节点消失；`TEMP/qtext-input-trace-7996.jsonl` / `14004.jsonl` 均有真实 drop 负载，没有 source-sync integrity failure：这里是合法但错误的语义转换，不会靠完整性警告自动拦住。

正式专项 `test-internal-drag-source-ui.mjs` 修前红测为图片节点 0、预期 1（`TEMP/qtext41-internal-drag-red.log`）。根因为 `editor-drop-text.js` 的捕获监听器只排除文件和某些结构 HTML；裸 `<img data-pm-slice>` 不在 `hasStructuredWebHtml()` 的块级选择器中，因此把内部拖动当外部文本，早于原生 ProseMirror drop 处理转为字面文本。

### 独立修复与升版

在纯文本 drop 捕获的入口用 `view.dragging` 排除同一编辑器发起的内部拖动。原生 Slice 已携带结构与 mark，应交还现有 ProseMirror 的移动/复制路径，而非重新解析 text/plain。本次没有扩大 HTML 白名单或修改所有外部富 HTML 的优先级，外部 `<br>` 字面文本 drop 仍由原先的安全插入处理。

专项完成图片移动、精确原始源码、FAB 保存、完整新 profile 重开后，立即升版至 **1.1.41**，未等整套泛化回归结束。补充 Ctrl（macOS Option）拖动复制用例，要求两个实际图片节点、精确源文及保存/重开。未更新依赖。

### 测试工具改进

- 新 `scripts/lib/native-drag.mjs`：默认后台 Electron 中截获浏览器拖放负载并按原样完成 drop，不使用系统键鼠、不抢用户焦点、不合成替代 HTML。原拖选测试只在实际图片/已有块选区移动场景启用它。
- `human-input.mjs` 新增显式 `keyEvents` 选项；默认逐字 insertText 不变。跨非可编辑块边界的旧拖选脚本继续使用原先物理文字键路径，但通过统一 helper 逐字提交。直接换成 insertText-only 在该形态没有文字输入，不能据此宣称产品输入回归。
- `test-plain-text-drop-ui.mjs` 改为系统 tmpdir 下独占 mkdtemp，不再递归删除固定 `/tmp` 路径；启用 Windows hidden frames，临时夹具保留供诊断。
- 保存/重开专项通过可见的 FAB 保存控件触发，与仓库现有保真用例一致；不将隐藏窗口中的 Ctrl+S 代作 Electron 原生菜单加速键人工验收。


## 最终41验证与本地交付

- desktop build、build:mobile、test:core、guide:check、git diff --check通过。
- 完整拖选回归通过60项，旧text-stats-ui保持原5字预期通过，统计idle布局边界通过。
- 最终41实际包（HM_TEST_APP_EXE指向dist/win-unpacked/QText.exe）后台、隔离profile、argv trace的8组9次脚本调用全部通过：internal-image move/copy、cold-drag四场景、plain-drop、text-stats-idle、完整text-stats、new-source-fidelity、unsaved-close、workspace-chrome。收集session97596退出码0，日志TEMP/qtext41-package-*.log；不是仍在等待的任务。
- 41没有单独重跑source-reprint192，不将40结果记为41结果。test:issue-98-ui未通过，见下节，不计入通过套件。
- 截至16:15核对15:59后42份input trace，source-sync-integrity-failure为0；这不替代未覆盖的人工操作或跨平台验收。
- 安装包dist/QText Setup 1.1.41.exe，157421265 bytes，未签名；SHA256为A1D9FB706A5DA29ADCE30C9A64C25D4E7536C857050798280B4130558FCB20DD。安装器、EXE、ASAR版本均41，421个out文件逐字节匹配。源码15:55:51、renderer15:58:45、ASAR16:01:35、安装器16:02:44。构建使用本地同版本Electron 45.8.1，publish never；未覆盖E:/QTEXT、未push/Release/deploy。

## 后续会话设置失败归因（2027-01-01）

原test:issue-98-ui包含Windows跳过的原生剪贴板断言与会话恢复设置测试。会话测试在关闭restoreSession后等待350ms，再通过stopBuiltElectron强制终止进程；重开实际为{ restored: false, setting: true }，不符合原断言。不能把Windows的SKIP记作剪贴板通过，也不能直接把会话失败当成正常关闭回归。

使用相同UI开关、独占临时profile、后台hidden frames及argv trace，以实际41包与解包39基线作四组对照。诊断没有改产品源码、没有主动flushStorage，也没有放宽原始设置检查：

| 包 / 操作 | 关闭开关后等待 | 冷重开restoreSession | 历史文件恢复 |
| --- | --- | --- | --- |
| 41，windowClose正常关闭并等待进程退出 | 353.6ms | false（保留） | 否 |
| 41，stopBuiltElectron强杀 | 353.0ms | true（回默认） | 否 |
| 41，stopBuiltElectron强杀 | 1203.7ms | false（保留） | 否 |
| 39，stopBuiltElectron强杀 | 361.3ms | true（回默认） | 否 |

证据TEMP/qtext41-session-persistence-diagnostic.log；夹具保留于TEMP/qtext-session-persistence-audit-NigdC9。现有settings.js的saveSettings在最后一次变更400ms后才请求main flushStorage，测试在防抖之前强杀。上述结果支持“旧版本也存在的异常退出落盘窗口”，不支持“41正常关闭也丢此设置”的结论。原测试未改、整套仍不计绿；后续应把正常关闭与异常终止的耐久性合同分别测试，不能仅延时凑绿，也不在尚未修产品时消耗1.1.42。

## 仍未关闭

- 长文档回切/输入长任务：本轮没有新的性能采样，不宣称40/41解决了整体卡顿。
- 极短时间内强制结束进程时，刚更改的会话恢复设置可能尚未落盘；本轮完成边界归因，尚未修改产品。
- 真实OS IME、macOS/Linux、移动真机与Windows原生剪贴板仍未完成验收；它们是验证空白，不是已经确认的产品缺陷。
