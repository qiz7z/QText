# 用户教程功能覆盖矩阵

> 用途：把用户实际看得到的能力、代码所有者、教程入口和发布前检查放在同一处。更新时间：2026-08-09。
>
> 状态说明：**已复核**表示教程步骤和当前实现边界已核对；**待发布截图**表示正文可用，但下次正式发布需用新安装包确认并重拍受影响界面；**待专项复核**表示已有教程，尚未按本轮变更逐项对照。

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
| 查找替换 | `useFindReplace.js` | `guide/productivity/find-and-replace.md` | 待专项复核：覆盖富文本、源码与模式切换后继续查找。 |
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
