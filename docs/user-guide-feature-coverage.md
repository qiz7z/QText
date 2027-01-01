# 用户教程功能覆盖矩阵

> 用途：把用户实际看得到的能力、代码所有者、教程入口和发布前检查放在同一处。更新时间：2026-08-09。
>
> 状态说明：**已复核**表示教程步骤和当前实现边界已核对；**待发布截图**表示正文可用，但下次正式发布需用新安装包确认并重拍受影响界面；**待专项复核**表示已有教程，尚未按本轮变更逐项对照。

## 2027-01-01 / 1.1.42–43 设置可靠性与代码块焦点（本地测试，未发布）

- guide/customization/settings.md 补充设置成功写入后立即请求持久化，以及断电/极短时间强制终止仍不能绝对保证的边界；不把该请求称为同步写入完成。
- guide/editing/code-blocks.md 补充代码块内部焦点样式的作用范围，不夸大为整体长文零卡顿。无新增界面或截图，公开下载与教程版本基线不变。

## 2027-01-01 / 1.1.41 文内图片拖动（本地测试，未发布）

- `guide/editing/images.md` 补充文内拖动保留图片节点和保存后的顺序，不变成 Markdown 字面文字、不额外复制资源文件。
- 验证采用浏览器原生 dragIntercepted 负载及后台 CDP drop，无系统前台拖动；公开教程版本和截图基线不变。

## 2027-01-01 / 1.1.40 首次拖选（本地测试，未发布）

- `guide/basics/interface.md` 补充冷打开含 YAML 文档或重回正文时无需预先单击，正向/反向选择都保留按下位置的文字。
- 已有截图、公开教程版本、下载与部署基线不变；没有新增截图。

## 2027-01-01 / 1.1.38–39 字符统计布局边界（本地测试，未发布）

- `guide/basics/interface.md` 补充仅光标、空选区和其他输入框不触发正文选区布局测量；富文本/源码真实选区与统计弹窗行为不变。
- 没有新增界面、截图、公开下载版本或部署。

## 2027-01-01 / 1.1.29–32 查找与替换细节（本地测试，未发布）

- 查找页补充输入法候选按键避让、Enter/Shift+Enter、连续替换焦点和刚打开即替换的未保存/持久化行为；大纲页纠正左右导航能同时使用的历史说明，不改变现有产品行为。
- 新 `test:search-interactions-ui` 覆盖受控 composition/229、工作区搜索、连续替换、未保存关闭、精确源码、撤销、阅读模式、按钮焦点、保存和冷重开。受控事件不等同真实 OS 输入法验收；公开版本和截图基线不变。
- 完整证据与本地打包状态见 `docs/detail-audit-2027-01-01.md`。

## 2027-01-01 / 1.1.25–28 长文档性能后续（本地测试，未发布）

- `guide/basics/interface.md`：补充大纲跟随缓存滚动偏移，以及隐藏块间提示/表格菜单的幂等更新；对应专项验证滚动位置读取 6→0、根节点写入 36→0、菜单 class 写入 2160→0。
- `guide/productivity/outline.md`：补充悬浮章节导航的焦点保持与隐藏列表样式复用；六次活动章节变化的重算列表项由 181→7，鼠标悬停和键盘聚焦展开均通过。
- v1.1.25–27 完成于 2026-12-31，v1.1.28 完成于 2027-01-01（Asia/Shanghai）。这些是本地构建，不修改公开版本号、下载入口或截图基线；尚未发布教程或重拍截图。

## 2026-12-31 / 1.1.20–24 深度检查后续（本地测试，未发布）

- `guide/basics/rich-and-source.md`：补充粗体/斜体/删除线邻接边界的字符实体说明；192 项源码重印及逐字输入、保存、冷重开专项通过。
- `guide/editing/images.md`：补充正文、列表、表格行内图片的缺省标题/空替代文字行为；实际逐字编辑后保存字节与冷重开图片数量验证通过。
- `guide/editing/tables.md`：补充选择时菜单保活，以及长表表头滚出视口、小窗口/横向滚动后的插入按钮定位；保留原截图与公开下载基线。
- `guide/basics/interface.md`：说明大纲滚动高亮复用行几何，不在每次高亮时强制读取布局；覆盖末项居中、窗口缩放与手动滚动。
- 未部署教程、未新增或冒充当前安装包截图；正式发布前仍需按新安装版本复核受影响截图。

## 2026-12-26 / 1.0.25 顶栏常用快捷键（本地测试，待发布截图）

- `guide/basics/interface.md`、`guide/productivity/shortcuts.md` 说明键盘图标、插入操作、快捷键与斜杠提示、自定义入口及模式限制。`npm run test:quick-actions-ui` 验证编辑结果和按键。发布前按新安装版本补拍界面，现有截图版本不变。

## 2026-12-25 / 1.0.24 顶栏右侧按钮组（本地测试，待发布截图）

- 已同步首次启动、界面、工作区、大纲和全局搜索说明：顶栏左侧保留首页标志、文档标签和新建按钮，右侧集中侧栏开关、文件浏览器、大纲、全局搜索和设置。左侧面板和手机抽屉位置不变。
- `npm run test:ink-ui` 检查宽窄窗口的按钮顺序、位置和点击区域。正式发布前按新布局重拍截图，公开下载与截图基线不变。

## 2026-12-25 / 1.0.23 桌面顶栏（本地测试，待发布截图）

- 更新界面、工作区、大纲、查找与替换、快捷键和设置页：顶栏左侧打开文件浏览器、大纲和全局搜索，右侧打开设置。侧栏收起不留图标列，手机保留抽屉。正式发布前重拍带窗口外框的截图，旧版截图与公开下载基线不变。
- 自动检查：`npm run test:ink-ui` 覆盖顶栏按钮的点击、顺序、拖拽区域与正文宽度；`node scripts/test-immersive-mode-ui.mjs` 覆盖全屏边缘唤出与正文避让。

## 2026-12-25 / 1.0.22 清墨界面（本地测试，待发布截图）

- `guide/basics/interface.md`、`guide/customization/settings.md`、`guide/customization/themes.md`：侧栏与首页、标签和窄窗状态栏、偏好设置分区、默认浅色与跟随系统。回归见 `npm run test:ink-ui` 和手动测试清单 A。
- 保留公开版本和截图基线；旧图按原版本标注。发布前从新安装的正式包重拍主界面、首页与设置页，复核字体页和其他含窗口外框的截图。

## 2026-09-19 / 0.13.224 正式发布复核

- `guide/editing/tables.md` 新增清空与重新填写说明，明确“否→空→是”、立即切源码、保存和冷重开范围；实际故障副本两种时序及独立样本已通过。
- 按用户明确要求将同一版本提升为正式版并设为Latest；表格页适用版本与发布文案已同步为0.13.224。未改界面布局，表格页没有截图；其他页面既有截图保留原版本记录，不伪装为本版新截图。
- 0.13.223的等价源码恢复、0.13.221–222的逐键性能改善保留；全局P0/P7c与Redis约1.9秒整篇同步长任务明确未关闭。

## 2026-12-15 / 1.0.14 Windows 本地验证

- Windows 安装页新增精确卸载清单和旧卸载器升级边界说明；公开截图基线不变。
- `npm run test:windows-uninstall` 用真实 NSIS 编译、执行隔离测试：清理全部已打包文件，保留根目录及 resources / locales / swiftshader / app.asar.unpacked 内额外文件；空安装目录会移除。
- 已生成 Windows x64 本地测试包 `dist/local-1.0.14/QText Setup 1.0.14.exe`（156700772 bytes）；EXE 与 ASAR 内版本均为 1.0.14，包内 357 个构建文件与当前 out 目录一致，精确卸载清单与实际 payload 一致，文档图标与当前资源一致且区别于应用图标。
- 当前新包已通过独立配置、默认后台模式的启动检查：QText 界面、preload 安全接口及 Markdown 测试文档均正常加载。沙箱内未连上渲染页面，沙箱外同样测试通过；没有为了测试关闭 Electron 沙箱。
- `npm run guide:check` 通过（40 页、9 张截图），仍保留公开截图基线 v0.12.10；本轮没有将旧图冒充新版本截图。
- 完整产品安装、升级和卸载尚未实机验收；隔离 NSIS 清理测试不等同于完整安装流程验收。
- 当前安装的生产应用未替换，未提交、推送或发布。

## 维护规则

- 教程站的公开版本和截图基线由 `guide/package.json`、`guide/public/images/vX.Y.Z/` 管理；本地测试包升级不能直接冒充正式发布。
- 新功能或行为变化先更新对应教程正文、FAQ 和必要的边界说明，再登记本表。
- 准备发布时，按“待发布截图”和“待专项复核”逐项验收，更新页面版本徽标、截图、网站下载信息和 `CHANGELOG.md`。
- 代码实现说明留在 `docs/`；用户教程只保留操作路径、结果、限制与安全提醒。

## 基础与编辑

| 功能 | 主要代码所有者 | 用户教程 | 状态 / 下次动作 |
| --- | --- | --- | --- |
| 新建、打开、保存、外部拖入、外部修改提醒 | `useFileOps.js`、`useDropOpen.js`、`useAppLifecycle.js` | `guide/basics/create-open-save.md` | 已复核桌面文件拖入和编辑器图片边界；下次发布检查外部保存冲突提示截图与文案。 |
| 多根工作区、文件树、文件操作 | `useWorkspace.js`、`useDropOpen.js`、`useSidebarTree.js`、`Sidebar.jsx` | `guide/basics/workspace.md` | 已复核：文件夹可选择或拖入，工作区只管理本地文件并与同步区分。 |
| 富文本 / 源码切换、源码 + 预览、原文保真、源码查找 | `useSourceModeSwitch.js`、`useSplitSourceRichSync.js`、`useSplitScrollSync.js`、`scrollAnchor.js`、`markdown-source-preservation.js` | `guide/basics/rich-and-source.md`、`guide/troubleshooting/files-and-save.md` | 已复核：双栏入口与桌面边界、只读预览、滚动联动、保存安全提示，以及段落/列表/引用/反引号/空块/400KB+ 长文档的完整家族矩阵均已对齐。 |
| 斜杠命令 | `editor-slash-menu.js` | `guide/editing/slash-command.md` | 待专项复核：确认所有可见别名与命令清单一致。 |
| 格式、图片、链接、附件 | `Editor.jsx`、`editor-dom-content.js`、`useAttachments.js` | `guide/editing/formatting.md`、`images.md`、`links-and-attachments.md` | 待专项复核：链接协议与附件路径应在发布前用真实文件再验。 |
| 表格、HTML 表格、单元格换行、列宽 | `editor-tablebreak.js`、`editor-table-click.js`、`editor-dom-layout.js`、`editor-html.js` | `guide/editing/tables.md` | 已复核：单击单元格编辑、自然宽度、内部横向滚动、HTML 表格窄布局、自适应列宽、长按实时调宽、不回跳，以及 PDF 保留列比例和紧凑行距均已写入。 |
| 代码块、Mermaid、LaTeX | `editor-codeblock-eager.js`、`editor-dom-content.js`、`editor-pdf-content.js`、`editor-mermaid.js`、`editor-math.js` | `guide/editing/code-blocks.md`、`math-and-mermaid.md` | 已复核编辑器/PDF 代码行号及 122 行虚拟化代码全文复制；下次发布仍需确认公式预览、灯箱和 PDF 长公式截图。 |

## 导航、效率与外观

| 功能 | 主要代码所有者 | 用户教程 | 状态 / 下次动作 |
| --- | --- | --- | --- |
| 查找替换 | `useFindReplace.js` | `guide/productivity/find-and-replace.md` | 本地1.1.29–32已复核：富文本/源码、模式切换、受控composition/229、替换焦点、未保存关闭及保存重开；真实OS输入法与发布截图仍待验收。 |
| 大纲、折叠、重排、悬浮章节导航 | `useOutline.js`、`Outline.jsx`、`FloatingOutline.jsx` | `guide/productivity/outline.md` | 待发布截图：正文已覆盖桌面悬浮导航及移动端差异。 |
| 命令面板、Review | `CommandPalette.jsx`、`editor-review*.js` | `guide/productivity/command-palette.md`、`review.md` | 待专项复核。 |
| 自定义快捷键 | `components/commands/`、`useKeybindings.js` | `guide/productivity/shortcuts.md` | 待发布截图：保持“编辑器原生命令暂不开放”的范围说明。 |
| 主题、字体、排版、自定义 CSS | `settings.js`、`settings/`、`customThemes.js` | `guide/customization/themes.md`、`fonts.md`、`settings.md` | 已复核：CSS 片段、真实选择器预览与返回设置时的片段停留已写入。 |

## 输出、同步与移动端

| 功能 | 主要代码所有者 | 用户教程 | 状态 / 下次动作 |
| --- | --- | --- | --- |
| PDF 导出中心 | `hooks/usePdfExport.js`、`components/pdf-export/`、`main/pdf-export.js` | `guide/output/export-pdf.md` | 教程已对齐真实 Buffer、8–24pt 正文字号、整体缩放、表格列宽/行距、尺寸、目录页、书签、页码范围、图片、Mermaid 和长公式；下次正式发布仍需用最新安装包复核截图。 |
| HTML 导出中心 | `hooks/useHtmlExport.js`、`hooks/useHtmlPreview.js`、`components/html-export/`、`main/html-export.js` | `guide/output/export-html.md` | 已用 0.12.48 新安装包和隔离测试文档复核正文、第一版边界及 1440×900 Studio 截图。 |
| Pandoc 文档转换 | `hooks/usePandocExport.js`、`main/pandoc-export.js`、`main/subprocess.js` | `guide/output/export-pandoc.md`、`guide/customization/settings.md` | 自动检测、手动选择、格式与安全边界已复核；Pandoc 3.10.1 已实际生成并检查 docx、tex、epub，教程说明了 SVG 等资源可能需要额外转换工具。 |
| 富文本复制、移动分享 | `editor-copy.js`、`editor-dom-content.js`、`capacitor-api.js` | `guide/output/rich-copy.md`、`mobile-share.md` | 桌面三通道复制与长代码块系统剪贴板已专项复核；移动分享仍待真机复核。 |
| 桌面 WebDAV / S3 云同步 | `useSyncWorkspaces.js`、`SyncSettings.jsx`、`main/sync/` | `guide/basics/cloud-sync.md`、`guide/troubleshooting/faq.md` | 已复核：明确工作区不会自动同步、根目录唯一 `.qtext/workspace.json`、WebDAV/S3、可选 User-Agent、上传/下载/双向同步、远端清空保护、冲突回收和仅桌面端。 |
| iOS / Android 只读与平台边界 | `capacitor-api.js`、`mobileReadOnly`、移动壳 | `guide/mobile/ios.md`、`android.md` | 已复核：只读模式和“移动端不提供云同步”已写明；真机发布前仍需手测。 |

## 不进入用户教程的项目

| 项目 | 原因 | 文档位置 |
| --- | --- | --- |
| AI 文档助手、Provider、Agent、插件生态 | Phase 0 只有请求契约、上下文快照和变更提案纯函数，尚无用户入口、密钥或网络请求。 | `docs/ai-product-architecture.md`、`docs/ai-vmark-phase-plan.md`、`docs/ai-readiness-audit.md`、`ROADMAP.md` |
| 云同步 v2 决策与实现细节 | 用户教程只说明安全行为；manifest、策略和恢复状态机属于开发实现。 | `docs/cloud-sync-v2-prd.md`、`docs/cloud-sync-v2-architecture.md` |
| 编辑器保真、模式切换和表格根因报告 | 用户需要知道结果与限制，不需要内部算法和故障历史。 | `docs/markdown-source-preservation.md`、`docs/issue-86-table-save-report.md` |
