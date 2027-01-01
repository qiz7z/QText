# 2026-12-30 深度检查与性能复核

> 2027-01-01 已追加 v1.1.25–28 长文档滚动优化及前后性能证据，见本文末尾；v1.1.19/24 的未关闭项须结合后续记录阅读，不能覆盖最新验证。

本轮是本地检查与修复，不是 GitHub Release。保留工作树原有改动，不替换用户的生产安装。

## 修复范围

| 版本 | 问题 | 验证边界 |
| --- | --- | --- |
| 1.1.15 | 源码重印反复投影只差编辑器 id 的未改标题 | 完整 inline fragment / marks / 可表达属性相同才快返；实际文字、层级、图片和链接变更仍校验 |
| 1.1.16 | 最终一致性校验重复进行同样的标题投影 | 只忽略 heading id，其他属性和完整 inline 节点精确比较 |
| 1.1.17 | 大纲每行反向扫描祖先，随活动标题更新重复计算 | 线性栈算法与原算法做 500 组随机差分；2 万标题恰好 2 万次 level 读取 |
| 1.1.18 | 无关共享根节点更新也触发全部表格列宽同步 | 独立后台 Electron 用例：旧包一次无关控件插入读取 6 个单元格列宽，新版为 0；真实列宽拖动和源码不变 |
| 1.1.19 | 长按未拖动、或拖回起点，把自动列宽改成手动宽度 | 原构建稳定复现；修复后自动/手动宽度各测无移动与返回拖动，预览撤销、无额外 dirty、源码/磁盘精确不变 |

标题比较单测分别证明：600 个未修改标题的重印和验证投影调用均由 1200 次降为 0。没有停用保存校验，没有通过更改 heavy 门槛强制切换 textarea，也没有修改 Crepe 保活/挂载语义。

## 串行性能复核

使用 `scripts/perf/profile-responsiveness-ui.mjs`，测试时不并发构建或其他 UI 测试。正常性能跑分关闭输入 trace；源码/表格功能回归仍在启动参数中开启 trace。所有文件为临时生成夹具，不包含私人文档。

- 同一脚本、同一 79,153 字符夹具，240 节、481 个标题，混合表格、嵌套列表、20 个代码块和本地 SVG 图片。
- 默认后台 Electron + Windows hidden frames，包含 CDP CPU 采样和帧/事件记录器的开销，不等同于真实前台屏幕延迟。
- 基线是原 v1.1.14 Windows 包，已核实 EXE / ASAR 版本及旧大纲实现；对照是当前 v1.1.19 `out/`，重复两轮。

| 指标 | v1.1.14 | v1.1.19 第 1 / 2 轮 |
| --- | --- | --- |
| 输入阶段 >50ms 主线程任务 | 157、295ms | 156ms / 131ms |
| beforeinput → input p95（非完整上屏延迟） | 14.2ms | 13.6 / 12.2ms |
| 富文本标签回切到两帧 | 125、207、178、179ms | 126、228、174、171ms / 211、226、184、203ms |
| 带大纲滚动帧间隔 p95 | 50.0ms | 50.1 / 50.1ms |
| 约 2.8s 空闲采样中的 >50ms 任务 | 0 | 0 / 0 |
| 保存后的磁盘逐字节对比 | 通过 | 通过 / 通过 |

输入停顿后的重复解析开销下降，但本轮受控复测**没有证明标签回切或整体滚动已显著提速**。早一轮观察到的滚动长任务次数 13 → 2 有运行间波动，不能当作普遍收益百分比。长文档显示时整篇样式/布局及滚动中控件/React 更新仍是后续优化点，不能宣称已达到稳定 60fps。

可复核的临时结果目录（本机）：

- `qtext-responsiveness-XD2a3m`：基线
- `qtext-responsiveness-V1bPDY`、`qtext-responsiveness-cytKbK`：当前两轮

各目录包含 `results.json`、阶段 CPU profile、合成 Markdown 和本地图像。路径在系统 TEMP 下，不提交采样文件。

## 测试工具修正

- 长代码块稳定性脚本原先把 CodeMirror 行的块内 `offsetTop` 当成全文坐标，并在隐藏窗口未持续出帧时点击屏外位置。改为内容坐标、逐步重算目的地、启用 hidden frames，并断言命中真实代码块后才点击。
- 修正后的脚本在原 v1.1.14 包与当前源码均通过 4 个长文档位置，最大偏移 1px。此项是测法修正，不是另一个产品修复，也不额外消耗版本。
- 宽表综合脚本同样启用后台出帧，不放宽原有功能断言。

## 最终源码检查结果

- `npm run build`、`npm run build:mobile`、`npm run test:core`、`npm run guide:check` 全部通过。移动端构建仍有既有大 chunk 提示，不能等同于已做真机测试。
- 当前 v1.1.19 通过 19 组业务 UI 检查：表格 mutation、无效列宽操作、长代码块滚动、大纲默认层级、大纲导航、标题左侧折叠按钮、完整折叠交互、折叠章节复制/剪切/拖动、新文档源码保真、列表转换、列表转换后立即输入/保存/重开、列表末尾与中间输入、多窗口全部保存退出、未保存关闭、首次另存为、关闭标签的内存释放、模式切换光标、最终 PDF 表格布局。
- 关闭 5 个曾挂载标签后，GC 后 Crepe 实例为 3 → 3（保留 2 个 DOM 编辑器），没有观察到实例持续累积；不是对所有资源种类无泄漏的证明。
- PDF 回归检查最终 PDF Buffer 的文字坐标和列比例，并验证自动列宽与手动调整后的导出；没有只检查导出 HTML。
- `node scripts/test-windows-uninstall.mjs` 通过真实 NSIS 清理测试：仅删除打包文件，用户额外文件在各目录层级保留。
- `git diff --check` 通过（仓库现有 LF/CRLF 提示不属于空白错误）。

### 明确保留的未关闭项

1. **源码重印 190/192**：`text typed over html right after bold is encoded (Yuque)` 和 `letter added after bold ending in punctuation is encoded` 仍返回 `reprint-verify-failed`。前轮已在原 v1.1.14 包核对为同两项失败，本轮 v1.1.19 再次确认；不删除断言，不把整套写成通过，需独立 trace-first 修复。
2. **宽表浮动列按钮**：独立 `TABLE_FLOATING_ONLY=1` 在原 v1.1.14 与当前 v1.1.19 都失败。真实命中按钮后 wrapper 被替换，列操作菜单 `data-show=false`，但横向位置均保持 1598，没有出现测试错误文案声称的“scroll reset”。这是菜单激活/保活的待查项，不应归因于本轮列宽同步改动；完整宽表综合脚本也在此停止，不能宣称通过。
3. **旧 transaction-owned 列宽脚本**：`test-table-column-width-transaction-ui.mjs` 仍要求已经退役的 journal capture。新旧版本均在 `journal captures: []` 失败；不能用它当作当前架构的通过门槛。本轮用真实拖动、完整节点宽度、源码、磁盘和 dirty 断言的新专项覆盖修改边界，但未删除旧脚本或其断言。
4. **剩余流畅性**：大文档回切多数仍在约 170–230ms，连续滚动的帧间隔 p95 约 50ms，输入/退格仍可见 >50ms 任务。后续优化应先分析布局/样式及控件更新，不应改成全局禁用校验、保活重挂载或强制源码模式。

本轮不代表 macOS/Linux 实机、手机真机或真实中文 IME composition 全部通过。所有自动化窗口均后台运行，不抢原生焦点。

基线核验在本轮打包之前完成。打包后的 `dist/win-unpacked` 已是 v1.1.19，不能再把该目录当作 v1.1.14 进行对照；如需重跑旧版，应从原安装包准备单独的隔离目录，而不是覆盖生产安装。

## 本地打包复核

- 安装包：`dist/QText Setup 1.1.19.exe`，157,410,500 bytes，Windows x64，未签名。
- EXE FileVersion 为 1.1.19，ProductVersion 为 1.1.19.0；ASAR 中 package.version 为 1.1.19。
- 421 个 `out/` 构建文件与包内文件逐字节一致；mutation 分类器与无位移列宽 guard 的修复标记均存在于包内。
- 打包后使用 `HM_TEST_APP_EXE` 直接启动新包，默认后台隔离 profile，启动时开启 input trace；表格 mutation、无效列宽操作、未保存关闭、首次另存为、全部保存退出、大纲导航共 6 组 UI 回归全部通过。
- 只生成并后台启动本地包进行验证，未覆盖生产安装，未提交、推送或发布 GitHub Release；旧版本输出未主动清理。


## 2026-12-31 后续深检（v1.1.20–24，本地未发布）

### 独立修复及版本

| 版本 | 根因与修复 | 专项证据 |
| --- | --- | --- |
| 1.1.20 | 新版 phrasing writer 不再消费 CJK attention handler 的前后转义请求；用兼容 joiner 接回该合同，保留原始标记、中文规则与完整校验 | 原来两项失败的真实逐字操作不再 declined；源码重印 **192/192**，两个真实编辑/保存/冷重开场景、75 种边界组合通过 |
| 1.1.21 | Milkdown 表格同一 immutable node 的选区更新返回 false，销毁 Vue 控件；仅同一节点复用视图，真实修改走原流程 | 宽表 far-right 点击列按钮后 wrapper 不替换、菜单可见、scrollLeft 保持 1598；完整 table-ui 通过 |
| 1.1.22 | 大纲 active-only effect 同步读取 panel/row rect 强制处理全文待布局；把行几何测量移到结构、尺寸与字体变化边界 | 六次真实高亮变化的 panel/row rect 读取 **12 → 0**；末项居中、窗口缩放、手动滚动与长文档导航通过 |
| 1.1.23 | remark 缺省图片 title 为 null，inline image schema 要求 string，ParserState 静默丢图；解析前规范化缺省字符串属性 | 正文/列表/表格三张图，缺省标题、空 alt、显式 title；逐字输入、精确磁盘字节、全冷重开均通过 |
| 1.1.24 | 长表表头已滚出屏幕，加列按钮仍放在 table.top 上方，被顶栏遮住；按钮约束到当前编辑视口，指示线与逻辑插入边界不变 | 1280×820、680×520、横向偏移 950；真实 hit-test 和点击，逐格验证只在目标边界加行/列，源码等价、精确保存及冷重开通过 |

行内图片旧版证据不只是测试 target 未找到：原文 `ab ![i](a.png) cd 中文 ef` 的 remark 有 image，PM 却只剩文字，随后真实输入会把原图片源码一并删除。修复在 parser/schema 边界，没有绕过一致性校验或用“忽略图片”放宽断言。

### 最新验证

- v1.1.24 标准 `out/` 构建通过；desktop build、mobile build、test:core、guide:check、git diff --check 全部通过。移动构建保留既有大 chunk 提示，未进行手机真机验收。
- 20 组 UI/编辑回归通过：源码重印、attention 边界、行内图片、视口插入行列、完整宽表、列宽、表格 mutation、无位移列宽、大纲跟随、大纲导航、大纲默认层级、HTML span、正文粘图、空行粘图、新文档保真、列表转换与保真、全部保存退出、未保存关闭、首次另存为、格式组合。
- `test-mark-combinations-ui.mjs` 默认矩阵 **324,673** 项全通过（不是 FULL=1 扩展矩阵）：五种块上下文、五种文字、十二种行内格式、图片/公式/换行、移除格式、随机三重格式及第二次编辑。此前两项 image target-not-found 也已关闭。
- `test-table-column-width-transaction-ui.mjs` 保留为兼容入口，转到 `test-table-column-width-ui.mjs`。明确废弃的是已经不存在的 journal capture 断言，不把它伪称为通过；新脚本以真实 hold-drag、完整 live PM JSON 仅目标列元数据变化、源码/磁盘/dirty 不变、BOM/CRLF、立即切源码、无变化长按及冷重开自动宽度验证当前合同。
- 修复 Windows npm 测试命令中的 POSIX 环境变量写法：改为 `--middle` 参数，仍兼容旧环境变量；列表末尾与中间场景都实际执行通过，不是跳过第二项。
- 首次另存为测试曾在新标签挂载前输入，trace 未出现对应输入事务，保存了空的新标签；现等新 scratch 的 DOM 和 harness 就绪，并先断言实际输入内容，再立即保存。该测试工具修正不计为产品 bug，不额外升版。
- 教程正文及功能覆盖矩阵已更新，公开下载/截图基线不变；未发布教程或新增截图。

### 串行性能复测：不夸大局部收益

使用相同 240 节图文/表格/代码混合夹具，关闭 input trace，性能测量不与 build、打包或其他测试并行。结果位于系统 TEMP 的 `qtext-responsiveness-Kt9xqr/results.json` 及各阶段 CPU profile：

| 阶段 | v1.1.24 本轮读数 |
| --- | --- |
| 空闲 | 未记录 >50ms 长任务 |
| 大文档回切四次 | 217 / 173 / 186 / 203ms |
| 输入 | 输入事件 p95 9.6ms；仍有一次 171ms 长任务 |
| 退格 | 输入事件 p95 12.9ms；仍有一次 71ms 长任务 |
| 大纲打开连续滚动 | 帧间隔 p95 50.1ms，仍有一次 56ms 长任务 |
| 保存 | 无 >50ms 长任务，最终磁盘全文逐字节相同 |

大纲高亮局部强制测量已经消除，但这轮读数**没有证明**整个长文档滚动/回切显著改善，也不代表稳定 60fps。后续应继续分析长文档显示时的 style/layout 与控件更新；不应以关闭校验、强制源码、改 heavy 门槛或卸载隐藏 Crepe 掩盖卡顿。macOS/Linux 实机、移动真机和真实中文 IME composition 仍未覆盖。


### v1.1.24 本地包复核（完成）

- 以 `electron-builder --win nsis --x64 --publish never` 生成 `dist/QText Setup 1.1.24.exe`，157,330,642 bytes，未签名；没有执行发布或安装覆盖。
- 安装包及 unpacked EXE FileVersion 均为1.1.24；ASAR package.version为1.1.24。421个 `out/` 文件与ASAR逐字节一致，attention/table selection/outline/inline image/viewport五项修复标记全部存在。
- `HM_TEST_APP_EXE` 指向本轮 `dist/win-unpacked/QText.exe`，以隔离profile、默认后台、argv input trace运行7组实际包回归：attention边界、行内图片、视口插入控件、完整宽表、大纲跟随、未保存关闭、首次另存为，全部通过。
- 未覆盖 `E:\QTEXT` 生产安装，未提交、推送或创建GitHub Release。旧安装器仍保留；`dist/win-unpacked` 已是24，不再作为19或14的基线。


## 2027-01-01 / v1.1.25–28 长文档热路径优化（本地，未发布）

### 四个独立修复与即时 patch

| 版本 | 定位及改动 | 红/绿专项证据 |
| --- | --- | --- |
| 1.1.25（12-31） | 上轮虽然移除了 rect 读取，`follow()` 仍在 React 改 active class 后读 `scrollTop`，强制同步布局。改用滚动边界缓存，初次测量交给布局后的 ResizeObserver | 加强旧测试：原24包六次 active 变化读取 scrollTop 6 次并失败；修复后 0 次，末项居中、窗口缩放及手动滚动通过 |
| 1.1.26（12-31） | `hideHint()` 对已隐藏提示每次仍写 data-show 并从 ProseMirror 根节点 remove 同一 class。添加幂等保护，包括重复移过相同 gap 时不再重复 add 根 class | 35 次真实滚轮、滚动5950px：根 class mutation 36→0，提示 data-show mutation→0，无 dirty/磁盘变化；完整块间操作套件通过 |
| 1.1.27（12-31） | 表格定位对所有已隐藏菜单无条件 remove 同一 class。只在实际有向下展开标记时移除 | 30张表、35次实际滚动：菜单 class mutation 2160→0，无 dirty/磁盘变化；完整宽表桌面/手机宽度套件通过 |
| 1.1.28（01-01） | Chrome invalidation tracking 发现活动圆点替换会因宽泛 :has 使隐藏悬浮章节列表全部按钮失效。主题规则限定到 body 的直接应用外壳，导航用 :focus-within 保持键盘展开 | 六次章节变化，隐藏列表重算项 181→7；hover 展开/离开收起、键盘聚焦展开/返回正文收起通过。:where(#root) 不增加原主题规则的 specificity |

每项在专项通过后立即升 patch，没有攒到整批结束才升版。前三项减少同步读和无效观察器工作，但不能单凭 mutation 数量宣称整体提速；实际大规模隐藏列表 restyle 由第28项的 invalidation 追踪确认。

原诊断 `qtext-responsiveness-YR2IMC/scroll-outline.timeline.json`：隐藏 `.floating-outline-item` 的 StyleRecalcInvalidationTracking 达45,637次，原因以 Related style rule 为主；nav/body 的 :has 在圆点替换时重复失效。该诊断打开 invalidation tracking，额外开销明显，不能与正常读数混用。

### 同夹具串行复测（不与 build、打包或测试并行）

沿用240节、图文/列表/24张表/代码混合夹具，普通富文本路由、Crepe 保活，未改 heavy 门槛或关闭内容一致性校验。每轮130个 native wheel，实际滚动22,100px；均检查最终保存文件全文精确相等。input trace、timeline 和 mutation 采样关闭，保留相同 CPU profiler；窗口均隐藏且启用 hidden frames，不抢焦点。

| 指标 | 原 v1.1.24 实际本地包 | v1.1.28 第一轮 | v1.1.28 最终源码复测 |
| --- | --- | --- | --- |
| 滚动阶段累计 RecalcStyleDuration | 2.5382s | 1.0523s | 1.1384s |
| 滚动阶段累计 LayoutDuration | 0.5426s | 0.5287s | 0.5258s |
| 滚动帧间隔 p95 | 66.7ms | 50.0ms | 50.0ms |
| 滚动 >50ms 任务 | 9次，最长80ms | 1次，75ms | 1次，79ms |
| 大文档回切4次 | 131/257/273/235ms | 169/325/207/226ms | 152/253/219/235ms |
| 输入事件 p95 / 输入阶段最长任务 | 18.4 / 155ms | 20.7 / 169ms | 18.6 / 217ms |
| 退格事件 p95 / 阶段最长任务 | 18.0 / 110ms | 15.7 / 89ms | 15.9 / 77ms |
| 保存阶段 >50ms任务、磁盘 | 0；精确相同 | 0；精确相同 | 0；精确相同 |

证据目录均在系统 TEMP：原包 `qtext-responsiveness-y7mhtv`；新版 `qtext-responsiveness-k4kjRH`、`qtext-responsiveness-NmI8D0`。第一轮仍用直接 #root 的同义限定；最后一轮使用不增加 specificity 的 :where(#root)，专项仍是7个重算项。

另有相同 timeline 诊断：24→28 的 follow 内强制样式/布局累计802.6→72.0ms，滚动累计 RecalcStyleDuration 1.9766→1.0530s；路径 `qtext-responsiveness-TfBzGz` 和 `qtext-responsiveness-5LL1Ud`。这不是正常测量，不与上表混算。

### 尚未解决的性能边界

- 本机同夹具滚动样式计算减少约55%–59%，但滚动 p95 仍50ms，不是稳定60fps；不能概括为“所有操作不卡顿”。
- 大文档回切仍有约150–325ms开销，输入阶段仍有169–217ms长任务；本轮没有证明这两项整体改善。后续继续以 profile 定位显示整篇文档的布局和输入停顿后的同步/React工作，不能通过卸载隐藏Crepe、放宽校验或强制源码模式掩盖。
- 未做macOS/Linux实机、移动真机或真实中文IME composition验收。测试中的输入仍采用逐字提交，既有 composition 自动化不是用户真实输入法认证。


### 当前源码回归收口

- 标准out的desktop build、共享renderer mobile build、test:core、guide:check和git diff --check均通过；移动构建保留既有大chunk提示，不等同手机真机验收。
- 当前源码17组UI/编辑回归通过：悬浮大纲style invalidation、大纲跟随与导航、块间提示idle写入、表格菜单idle写入、源码重印192/192、新文档保真、完整列表转换/末尾与中间输入保真链、行内图片、代码块滚动、完整宽表、视口插入行列、列宽、未保存关闭、首次另存为、workspace polish、workspace chrome。
- 完整block-gaps专项在第26项修复后已经通过：19组封闭块配对、LF/CRLF精确磁盘、点击/拖选/空行插入/撤销、嵌套列表/引用/front matter/标题折叠、提示线/上下文菜单、Enter和只读行为。此后没有改它的交互逻辑。
- 本轮没有重跑324,673项格式组合，不把上一轮结果当作此次新增验证。源码重印、逐字输入、源码切换、保存及冷重开仍保留；未放松校验，未改变源码textarea或隐藏rich editor的挂载合同。


### v1.1.28 本地交付包

- `electron-builder --win nsis --x64 --publish never` 完成，生成 `dist/QText Setup 1.1.28.exe`，157,327,268 bytes，未签名。安装器FileVersion/ProductVersion=1.1.28；unpacked EXE FileVersion=1.1.28、ProductVersion=1.1.28.0；ASAR package.version=1.1.28。
- 421个标准out文件与ASAR内容逐字节一致；滚动位置缓存、幂等gap class、悬浮focus-within及固定外壳selector标记存在。package和lock根版本均1.1.28。
- 设置HM_TEST_APP_EXE指向本轮 `dist/win-unpacked/QText.exe`，默认后台、隔离profile、argv `--qtext-input-trace` 实跑7组通过：悬浮样式失效、跟随scrollTop读数、gap idle写入、table idle写入、视口插入行列、未保存关闭、首次另存为。实际包同样重算项7、scrollTop跟随读取0、gap及table重复属性写0。
- 未覆盖生产安装，未提交、推送或发布GitHub Release；旧安装器保留。unpacked已更新28，不能继续作为24基线。审计和交接文档保留了外部TEMP基线证据位置。
