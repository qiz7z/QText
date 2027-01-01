# 2027-01-01 查找 / 分屏 / 源码预览后续审计

本轮在 v1.1.32 累计工作树上继续；保留已有修改，不 reset / clean。不提交、不推送、不发布，不覆盖生产安装。每项独立修复专项通过后立即升一个补丁版本，当前 v1.1.37。

## 1. v1.1.33：双文档分屏的查找目标

- 后台真实 UI 红测：右栏有两处 `needle`，左栏有一处，右栏聚焦后查找不能得到 `1/2`。
- 根因：App 仍传左栏 activeId / host，源码后端还会全局选择第一个可见 textarea；稳定回调里的 richView 也可能捕获首次 activeId。
- 修复：使用 focusedTab.id 和每个标签自己的 editorHosts/sourceTextareas，从最新目标 ref 解析查找后端，不覆写源码切换器的 sourceRef。左栏源码不再让右栏富文本被误判为源码。
- 专项绿：md/md、txt/txt、md/txt、txt/md 四种组合，左右栏查找、替换、dirty 和精确保存互不串扰。后续泛化补上左栏源码 + 右栏 md/txt 两种组合，六组全部通过。

## 2. v1.1.34：正文变化后的结果缓存

- txt 和 md 分别红测：查找三处后，在正文逐字插入含第四处匹配的前缀，计数仍未变成四处。
- 修复：查找栏打开期间只订阅被搜索 textarea 的 input 或富文本根的内容变化，按帧合并刷新；被动刷新不移动光标、不抢焦点、不推进 find 的视口所有权时间戳。跳转/替换前比较目标、表面和 source value / PM document 快照，必要时同步重建位置。
- 延迟刷新记录目标、模式和查询；关闭、导航、切换及新搜索取消过期帧。富文本替换不再使用不可取消的裸 rAF。
- 专项绿：逐字输入、撤销恢复计数、光标不被刷新移动、同一个 JS task 两次替换、替换全部、原始字节保存、替换后同 task 关闭不复活高亮。两种后端均通过。
- 测试没有假定 textarea 的多次逐字输入一定合为一个原生 undo 事务；该输入过程允许逐步撤销至原文。替换事务的一次 undo 仍由原 boundaries 套件保护。

## 3. v1.1.35：命令面板 IME 键盘边界

- 受控原生 KeyboardEvent 红测：isComposing 的 ArrowDown 被 preventDefault，说明抢占候选键。
- CommandPalette 复用 isImeKeyEvent，同样检查 React nativeEvent 和 legacy 229；没有重写快捷键系统。
- 专项绿：composition / 229 下 Up、Down、Enter、Escape 均不消费、不移动、不执行、不关闭；普通导航、筛选、执行“在文件中查找”和 Escape 关闭继续可用。
- 此为受控事件回归，不是实际操作系统输入法验收。

## 4. v1.1.36：替换不通知同文档的预览

- “源码 + 预览”与双文档分屏分别验证，保持前者右侧只读。
- 红测：源码和磁盘已是 found，右侧仍是 needle；等待八秒也未同步。
- 修复前已启用 argv --qtext-input-trace。TEMP/qtext-input-trace-33064.jsonl 显示该文档只有初始 heading-id 事务，替换后没有新的预览事务；没有 integrity failure 事件。这是程序化 textarea 命令漏通知，并非校验器已经报告的重印分歧，不以关闭校验解决。
- 修复：源码替换把 applyTextareaSourceEdit 返回的原始源码交给既有 onSourceInput 预览 owner；不制造 DOM 输入事件，不另建同步器。
- 专项绿：源文替换、立即精确保存、只读预览更新、正常退出后保留最新正文。

## 5. v1.1.37：待同步时退出 / 切标签

- v36 专项通过并立即升版后继续家族回归，发现同 task 替换再退出时预览 debounce 被取消，但旧富文本重新暴露。
- 红测 trace TEMP/qtext-input-trace-38216.jsonl 同样没有替换后的富文本事务；已先核对事件及 DOM 结果，未放松完整性保护。
- 修复：预览 owner 保留自己接收的最新原始源码；退出/切标签时收尾该 id 的当前 revision，再取消旧任务。收尾可使用已卸载 textarea 对应的已捕获原始源码，不从另一标签取值，也不序列化旧预览。
- 专项绿后立即升至37；继续泛化：结构化源文含紧凑列表、表格、加粗；正常替换、同 task 替换退出、CRLF 原始字节、切标签再返回、逐字普通输入后立即退出，五项全部通过。立即保存与富文本展示均一致。

## 测试工具与教程

- 新入口：test:find-pane-target-ui、test:find-live-edits-ui、test:command-palette-ime-ui、test:find-source-preview-ui（后者包含五次独立启动）。
- 所有新 UI 脚本均使用 launchBuiltElectron 默认隔离后台及 argv trace，Windows 开启 enableHiddenFrames，不抢系统焦点。正文和查询通过 human-input 逐字提交，特殊键用原始 key event；按钮命令使用真实 DOM 按钮，不绕过产品事务。
- 旧模式切换脚本补隐藏帧；旧 source-rich UI 脚本改唯一 mkdtemp，去掉固定 /tmp 目录递归删除，并补隐藏帧。这些是测试工具修正，不另消耗产品补丁。
- 更新查找、命令面板、分屏、源码预览对应教程、CHANGELOG 和手工清单。不更新公开下载版本，不伪装新截图。

## 最终验证与打包

当前 v1.1.37 最终验证已通过：

- npm run build、npm run build:mobile、npm run test:core、npm run guide:check、git diff --check；mobile 保留既有大 chunk 警告，不是移动真机认证。
- 16组 UI 套件 / 23次独立脚本调用：原 search-interactions 四项、新聚焦分屏、正文动态结果、命令面板 IME、源码预览五项、find-open 模式切换、原 source-rich UI、全局搜索、完整阅读模式、source-reprint 192/192、新文档保真、未保存关闭、首次另存为、workspace chrome/polish、大纲导航。
- 日志 TEMP/qtext-final37-{build,build-mobile,test-core,guide-check,search-interactions-ui,find-pane-target-ui,find-live-edits-ui,command-palette-ime-ui,find-source-preview-ui,find-open-mode-switch-ui,source-rich-split-ui,global-search-ui,reading-mode-ui,source-reprint-ui,new-source-fidelity-ui,unsaved-close-ui,save-as-new-file-ui,workspace-chrome-ui,workspace-polish-ui,outline-navigation-ui}.log。

首次 electron-builder --publish never 在下载运行时阶段遇到 connect ETIMEDOUT 20.247.166.64:443，尚未改写原32包。确认本地 node_modules/electron/package.json 为相同45.8.1后，以命令行 --config.electronDist=node_modules/electron/dist 使用已有运行时重试，不改项目依赖或持久打包配置；日志 TEMP/qtext-final37-package-local.log。此为网络/工具问题，不另升产品版本。本地重试已成功，最终交付：

- dist/QText Setup 1.1.37.exe：157,416,525 bytes，未签名；FileVersion / ProductVersion 均为1.1.37。
- dist/win-unpacked/QText.exe：FileVersion1.1.37、ProductVersion1.1.37.0；ASAR package.version1.1.37。
- 标准 out 的421个文件与实际 ASAR（含解包worker）逐字节相同；Windows asar API 使用原生路径分隔符。验证日志 TEMP/qtext-final37-package-verify.log，元数据/校验和日志 TEMP/qtext-final37-installer-{metadata,sha256}.log。
- 安装器 SHA256：43FC4900B5AA051BB25442962844869FD7C7A56AD0C26F2F5D80AA52AA530507。
- HM_TEST_APP_EXE 指向实际37 unpacked EXE，隔离profile、默认后台、argv trace 跑8组 / 15次脚本调用全部通过：原search四项、新六组分屏、正文结果刷新、命令面板IME、源码预览五项、find-open模式切换、未保存关闭、首次另存为。日志 TEMP/qtext-package37-*.log。
- 没有覆盖 E:\QTEXT，没有提交、推送或对外发布。dist/win-unpacked现为37，不能再作32基线；旧安装器保留。

## 仍未覆盖

本轮不做新的性能采样，不关闭旧长文回切/输入长任务；不重跑324,673项格式组合。不宣称所有卡顿已经消失。macOS/Linux、移动真机和真实中文 IME 尚未人工验收；mobile build 只是共享 renderer 构建验证。
