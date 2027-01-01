# 2027-01-01 / v1.1.38–39 字符统计布局边界复核

本轮接着 v1.1.37 继续检查未关闭的性能边界；不是发布任务。保留累计工作树，不 reset/clean，不覆盖生产安装，不提交、推送或发布。

## 根因与修复

`useTextStats.js` 的选区读取先访问 `host.offsetParent`，再判断浏览器选区是否存在、是否只是光标、是否来自其他输入框。在刚切换富文本标签、布局失效时，这次本来不需要的可见性检查会强制整篇同步样式/布局。

- 修前真实后台 Electron：6 次仅光标的 select 通知触发 6 次 host getter，堆栈均指向统计 owner 的 read；专项红测日志 `TEMP/qtext-stats38-red.log`。
- 正常性能基线（37）使用 79,153 字符、240 节、481 标题，含列表、表格、代码和本地图片。四次回切 218/176/174/176ms，输入阶段最长任务127ms，滚动帧间隔p95为33.5ms；保存逐字节相等。目录 `TEMP/qtext-responsiveness-JW214o`。
- 单独 timeline 诊断（额外开销，不与正常跑分混算）在四次回切中记录统计 read 的 UpdateLayoutTree 59.7ms + Layout 46.2ms。目录 `TEMP/qtext-responsiveness-2KO8DV`。
- 修复仅重排短路判断：空选区、仅光标、其他输入框与正文外选区先返回；真实正文选区才检查 host 可见性。没有禁用统计、改挂载/样式隐藏语义、改 heavy 门槛或跳过内容一致性校验。
- 专项绿后立即升1.1.38，再继续综合回归；并非攒到整批结束才升版。

## v1.1.39：浏览器选区本身的同步布局

38只排除了多余host getter，串行复测仍未证明整体提速；继续timeline诊断发现Chromium的Selection.rangeCount本身也会刷新整篇布局。不能把host getter下降就写成整体性能收益。38阶段正常结果在TEMP/qtext-responsiveness-F50Kqu，诊断在TEMP/qtext-responsiveness-ACmp4m。

- 加强专项：拦截统计owner读取的Selection.rangeCount，38上仅光标6次通知仍读取6次，日志TEMP/qtext-stats38-selection-red.log。
- 独立修复：从已有Editor API获取ProseMirror model selection，empty时在浏览器选区API之前返回；其他输入框同样先排除。真实选区仍核对所属文档和可见性，不移除安全判断，不改Editor.jsx。
- 加强专项绿：仅光标、无浏览器选区、其他输入框这三类的host和rangeCount均0；正文外仍保留必要DOM选区检查，但host测量为0。富文本、源码和统计弹窗的正确计数全部保留。绿后立即升1.1.39，再继续最终回归。

## 专项与边界

新增 `npm run test:text-stats-idle-layout-ui`。每种空操作6次事件，host getter均为0：仅光标、无浏览器选区、焦点位于其他输入框、正文外选择。真实富文本选区及源码选区仍显示“5 / 26 字符”，统计弹窗保留选区，源码光标恢复全文数；新增原始 Shift+ArrowRight 连选1字/2字、ArrowRight 折叠回全文的检查，防止仅光标快路径吞掉后续真实选择。选区操作无dirty、磁盘逐字节不变。

测试使用默认后台 `launchBuiltElectron`、Windows hidden frames、argv input trace 与独立临时profile；正文外输入通过 human-input 逐字提交。不是前台真机输入法验收，没有覆盖生产安装。

## 旧统计拖选套件的未通过项

旧 `npm run test:text-stats-ui` 在第一项鼠标拖选处预期5字、实际浏览器选中“们去公园”4字，统计也正确显示4。在原37实际unpacked包、38源码及最终39实际包均复现，不是38/39的选区判定才引入。39包的原断言再次报4 / 56、预期5 / 56，日志TEMP/qtext-package39-test-text-stats-ui.log；追加失败诊断后重跑仍为4字，浏览器实际选中“们去公园”，日志TEMP/qtext-package39-test-text-stats-ui-diagnostic.log。临时试过坐标细化、page-focus emulation及鼠标协议输入，未解决；没有据此改产品选择逻辑，也没有把预期从5改为4。撤回临时坐标探针，仅保留该脚本按仓库合同启用hidden frames、逐字输入，以及失败时输出实际浏览器选中文字的测试诊断修正；原几何与5字断言未放宽。

该整套测试**不计通过**；仍需区分后台CDP拖选限制与既有产品选择边界。新增专项的确定性富文本/源码选区计数、弹窗及无效选区布局边界已通过，但不能替代这套真实拖选验收。

## 最终39串行性能复测

使用同一个生成夹具与同一个脚本，桌面正常采样不开input trace、不与build/UI测试并行；Timeline另跑，不混入正常结果。

| 指标 | 37正常基线 | 39最终正常采样 |
| --- | --- | --- |
| 四次回切观测耗时（ms） | 218 / 176 / 174 / 176 | 187 / 165 / 179 / 193 |
| 输入阶段最长任务（ms） | 127 | 124 |
| beforeinput→input p95（ms） | 10.4 | 10.4 |
| 滚动帧间隔p95（ms） | 33.5 | 33.4 |
| 滚动累计样式 / 布局（s） | 1.0851 / 0.3980 | 1.1159 / 0.3702 |
| 保存与期望源码逐字节相同 | 是 | 是 |

39正常目录为TEMP/qtext-responsiveness-VLw9Zc，日志TEMP/qtext-continue39-perf-final.log。仅单次可比采样，不足以证明整体速度稳定提升，不能把数毫秒的波动写成优化百分比。beforeinput→input不是完整上屏延迟，回切观测耗时也不等于所有后续任务都结束。长文档回切与输入停顿仍未关闭。

最终独立Timeline目录TEMP/qtext-responsiveness-tc8bMi，日志TEMP/qtext-continue39-timeline-final.log。核对原始六阶段trace中统计read2（本次index-D4YnDgKE.js第27808–27998行）的调用栈：由其触发的UpdateLayoutTree/Layout事件均为0。基线37回切的该owner曾累计59.7ms样式+46.2ms布局；本次回切剩余的同步布局转由标签reveal等路径及浏览器帧承担，不能把布局总量视为消失。Timeline输入最长154ms属于额外诊断开销结果，不与正常采样124ms混算。没有修改隐藏编辑器布局语义或冒险去掉标签可见性处理。

## 验证与交付

最终39的desktop/mobile构建、test:core、guide:check、test:text-stats，以及统计专项、查找交互、六种分屏查找、实时查找、源码预览五场景、未保存关闭均已通过。最新版统计专项独立重跑通过，包含新增原始键盘选区检查。

源码重印192项、新建Markdown逐字输入保真、工作区chrome（分屏统计/保存目标、排版、标签、主题）与polish（浅深色、宽窄窗口、弹窗、焦点和减少动效）均通过，git diff --check通过。日志均在TEMP/qtext-continue39-*.log。

### 本地安装包核对

- 命令：npm exec -- electron-builder --win nsis --x64 --publish never --config.electronDist=node_modules/electron/dist；使用本地同版本Electron 45.8.1，不修改依赖或持久配置。
- 安装器：dist/QText Setup 1.1.39.exe，157418553 bytes，未签名；SHA256为36B3581BF22B47B054581B185DCA2F800E496A6072D6B109CCD88243113CF330。
- 安装器、EXE文件版本和ASAR package版本均为1.1.39；421个out文件（含unpacked worker）与ASAR逐字节匹配。
- 打包日志TEMP/qtext-continue39-package.log。未覆盖E:\QTEXT生产安装，未提交、push、Release或部署，旧安装器保留。dist/win-unpacked现为39，不再可用作37基线。

### 实际39包后台烟测

以下全部使用HM_TEST_APP_EXE指向dist/win-unpacked/QText.exe，默认后台、不抢原生焦点、隔离测试profile并在argv启用input trace；7组、14次脚本调用全部通过，日志TEMP/qtext-package39-*.log：

| 入口 | 结果 |
| --- | --- |
| test:text-stats-idle-layout-ui | 通过；无效统计读取、真实富文本/源码选择、原始Shift选字、弹窗、无dirty/磁盘不变 |
| test:workspace-chrome-ui | 通过；分屏全文统计与保存目标、排版、标签、主题 |
| test:search-interactions-ui（4次脚本调用） | 通过；受控IME/229、焦点、精确替换、撤销、关闭与冷重开 |
| test:find-pane-target-ui | 通过；六种富文本/源码/纯文本分屏组合 |
| test:find-source-preview-ui（5次脚本调用） | 通过；替换/立即退出、CRLF、切标签、逐字输入 |
| test:new-source-fidelity-ui | 通过；逐字标记、段落边界、精确保存 |
| test:unsaved-close-ui | 通过；窗口/标签关闭提醒、取消、保存、写失败、放弃 |

额外旧test:text-stats-ui仍在首项鼠标拖选处失败，单独记录，**不计入上述通过结果**。未用前台模式规避后台拖选问题，也未声称真实OS输入法、生产安装或跨平台真机已验收。

## 仍未关闭

这项修复消除无意义的同步布局触发点，不承诺整篇文档的浏览器最终布局不再发生，也不承诺整体回切/输入已经无卡顿。Windows长文、macOS/Linux、移动真机、真实OS输入法仍须分别验证。未重跑324673项格式组合。
