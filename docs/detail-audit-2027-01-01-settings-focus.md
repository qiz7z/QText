# v1.1.42–43 设置可靠性与代码块焦点审计（2027-01-01）

## 范围与约束

在v1.1.41累计工作树上继续，保留其他未提交修改。本轮没有替换E:/QTEXT生产安装，没有提交、推送、Release或部署。没有修改heavy门槛、隐藏Crepe挂载合同或源码一致性校验；没有改App.jsx / Editor.jsx的编辑管线。每个独立问题专项通过后立即分别升1.1.42、1.1.43，再继续泛化回归。

## 1.1.42：设置写入后的延迟持久化窗口

### 红测与根因

上一轮已确认：关闭restoreSession后约350ms内强制结束进程，重开变回默认true；正常关闭保持false，延时1200ms强制退出也保持false。39旧包复现同样边界，属于已有风险，不是41正常退出的新回归。settings.js在最后一次变更400ms后才请求main flushStorage。

新增test:settings-persistence纯测试先红：调用saveSettings后尚无flush请求。保留原350ms时限的UI用例在实际41包也红：重开{ restored:false, setting:true }。证据TEMP/qtext42-settings-unit-red.log、TEMP/qtext42-session-red.log。

### 修复与专项

- 成功localStorage写入后立即发出已有的flushStorage IPC请求；不再等400ms。没有同步磁盘IO，不把异步请求称为系统写入完成。
- 文档输入不调用saveSettings；会话快照保持自己的调度。移动端/无桥接仍只使用localStorage；序列化或quota失败不请求flush，桥接异常不撤回已完成的localStorage写入。
- 纯测试验证每个快照（包括快速后继快照）立即请求刷新、无桥接、写入/序列化/桥接错误。
- UI分别验证350ms强制结束、立即正常关闭、快速连续关闭/开启/关闭后350ms强制结束，冷重开设置仍false、历史文件不恢复、显式启动文件仍打开。
- 专项通过后立即升1.1.42。后续将测试的强制结束明确改为SIGKILL，避免POSIX上的SIGTERM实际走正常退出；macOS正常窗口关闭等待窗口关闭而非错误要求应用进程必须退出。Windows最终三种模式再次通过。

这是缩短异常退出落盘窗口，不保证进程在IPC送达或操作系统完成写入前被杀、断电等任意时刻的绝对耐久性。

## 1.1.43：CodeMirror焦点选择器连带失效正文

### 定位证据

固定79,153字符、240节、481标题、表格/代码/本地图片夹具，用实际41包与当前源码在同机后台串行采样，普通采样不开input trace，timeline/invalidations另跑，不把额外诊断开销混进正常数据。基线目录TEMP/qtext-responsiveness-Yhyqvn、V3YLjI；trace目录PNpsV8、1GR6Ex。

41的输入阶段长任务中，三次UpdateLayoutTree各重算8627个元素。invalidationTracking指出ProseMirror的:focus触发“Invalidation set invalidates subtree”，选择器来自CodeMirror的“.cm-content :focus ::selection”。Chromium在检查祖先是否真为cm-content之前，保守地将任意获得焦点元素的整个子树失效；不是源码重印或统计计算本身。

临时内存CSS对照保留相同文档、恢复原规则再测：原规则聚焦约38–47ms，改为局部标记约2–4ms；加:not(.ProseMirror)、:not(#write)或限定input/textarea等的:is约束都未解除失效，因此未将这些无效尝试写进产品。

### 修复

vite.milkdown-fixes.mjs新增精确匹配、升级漂移即构建失败的CodeMirror补丁：

- hideNativeSelection中的后代:focus选择器替换为.hm-cm-native-focus。
- 与该theme一起安装ViewPlugin，仅在CodeMirror contentDOM内部的原生控件focusin/out时维护标记；CodeMirror主contentDOM不打标，继续使用原绘制选区。
- 处理扩展安装时已聚焦控件、焦点移动、销毁时移除监听器和残留标记。所有使用drawSelection的实例（含延迟挂载）共用相同合同，不依赖某个编辑器当前可见。
- 桌面、移动生产和开发预打包走相同补丁；未编辑node_modules、未改依赖版本，没有删除原生控件选择颜色规则。

### 专项红 / 绿

- 新test:codeblock-focus-scope-ui在实际41包产生9次CodeMirror引起的正文子树失效，断言0失败。最终相同测试（含后台CDP焦点模拟）再跑41仍红，日志TEMP/qtext43-focus-red-final-harness.log。
- 修后该owner失效为0；原生输入控件保留选择文字、非透明光标和系统Highlight背景；控件之间移动/回到CodeMirror时标记正确清除。
- 正文聚焦不dirty、不修改磁盘；真实逐字代码输入、精确保存、新profile完整重开通过。专项通过立即升1.1.43。
- test:codemirror-focus-scope额外验证扩展初始聚焦、重配/销毁、旧focusout隔离、build/dev匹配及依赖源码改变时的fail-closed。
- 隐藏窗口仅使用CDP focus emulation，不抢OS原生焦点；该状态下仍能观测其他原生选择/布局开销，未将“CodeMirror这一owner失效为0”夸大成全部聚焦耗时消失。

## 普通性能交错对照

每次独立profile、相同夹具/240节/本地图片、保存后原始源文逐字节相同；顺序41-A → 43-A → 41-B → 43-B。结果均在TEMP/qtext-responsiveness-*/results.json，不使用单次百分比宣传。

| 指标 | 41-A / 41-B | 43-A / 43-B |
| --- | --- | --- |
| 输入阶段>50ms长任务 | 121ms / 126ms | 无>50ms记录 / 76ms |
| 逐字CDP往返最大值 | 163ms / 169ms | 83ms / 84ms |
| beforeinput到input p95 | 9.5ms / 11.1ms | 10ms / 11ms |
| 回切四次观测 | 224/166/180/177；201/176/175/176ms | 221/180/177/204；140/198/180/178ms |
| 滚动帧间隔p95 | 33.4ms / 33.4ms | 33.4ms / 33.4ms |

43普通采样目录flteuU、FeCRlO。第一轮43另有一处1016.7ms帧间隔（未在第二轮重现，背景帧/系统调度等原因尚未归因），保留原始证据，不用p95掩盖最大值；因此不能宣称全部滚动卡顿已解决。beforeinput到input不是完整上屏延迟，CDP往返不是用户端到端延迟。

独立43 Timeline在TEMP/qtext-responsiveness-auQ1Kz：输入阶段UpdateLayoutTree(frame)累计46.5ms，41独立Timeline为121.1ms；43仍有75ms长任务、回切183.1ms样式与30.3ms布局在Tabs reveal路径，滚动仍有原生/CodeMirror测量开销。正常样本退格长任务仍约66–67ms。标签切换、滚动未见稳定提升，不声称整体长文零卡顿。

## 回归与本地包

### 构建与源码回归（最终43）

- npm run build、build:mobile、test:core、guide:check、git diff --check全部通过。公开教程仍为原有v0.12.10截图/版本基线，不冒充已发布。
- 源码构建的15组UI回归全部通过：settings-persistence（三模式）、codeblock-focus-scope、codeblock-tab-selection、codeblock-fold、codeblock-scroll-stability、source-reprint（192项）、new-source-fidelity、ime-source-fidelity（受控Chromium composition）、command-palette-ime、search-interactions（四次调用）、drag-select（60项）、text-stats（完整套件）、source-rich-split、unsaved-close、settings-window。
- 代码滚动专项覆盖4处content-visibility位置，最大相对偏移1px；Tab缩进/Shift+Tab/空光标及精确源码保存通过。独立设置窗口的实时滑块、CSS、主题、字体预览、跨窗口设置和关闭合同通过。云同步用例仅验证正确路由/未保存路径收集，未配置云端时预期错误，不视为真实远端同步成功。
- 旧测试仅补hidden frames、改用系统tmpdir独占目录并保留诊断夹具，未放宽断言；受控composition注释纠正为不等于真实OS IME。

### 本地安装包与实际包复测

- 打包命令：npm exec -- electron-builder --win nsis --x64 --publish never --config.electronDist=node_modules/electron/dist，使用本地同版本Electron 45.8.1；无依赖/持久发布配置变化。
- 文件：dist/QText Setup 1.1.43.exe，157405305 bytes，未签名；SHA256 C64BFF16A393516105DB1CECAC657E3A36F1C7D8D09D67D10DC47973D9ACF01A。
- package/lock根与安装器/EXE/ASAR版本均为1.1.43，421个out文件与包内（含unpacked worker）逐字节相等。
- 鲜度：最后相关应用源码18:14:52 → renderer18:18:18 → ASAR18:20:34 → 安装器18:21:39（2027-01-01）。后续仅修改测试/审计文档，未出现应用源码比包新的情况。
- 实际43包通过HM_TEST_APP_EXE指定dist/win-unpacked/QText.exe，后台/独占profile/argv trace跑9组12次调用全部通过：settings-persistence三模式、codeblock-focus-scope、codeblock-tab-selection、cold-drag四场景、internal-image move/copy、new-source-fidelity、text-stats-idle、unsaved-close、workspace-chrome。另在实际43包单独重跑source-reprint192项通过。
- 原test:issue-98-ui现在退出码0，其中会话设置350ms强制结束再重开通过；原生系统剪贴板在Windows仍明确SKIP，不能把入口退出码0当作所有子项通过。
- 17:30后90份trace扫描source-sync-integrity-failure为0；这是覆盖范围内的结果，不是证明任意文档/操作绝无问题。
- 日志TEMP/qtext43-*.log；性能夹具和证据留在TEMP；未替换E:/QTEXT生产安装，未commit/push/release/deploy，旧安装器未清理。dist/win-unpacked现为43，不再作为41性能基线，后续对照需解包保留的41安装器。

## 未验收边界

- 真实OS中文输入法候选UI（CDP composition不等于真实OS IME）、macOS/Linux实机、移动真机和Windows原生系统剪贴板仍需单独验收。
- 长文回切、原生焦点/选择、退格及滚动剩余长任务继续保留，未通过改变隐藏挂载或关闭完整性校验规避。
- 无新增教程截图，公开教程版本/下载/部署基线不变。
