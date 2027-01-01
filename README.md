# QText

**简体中文** · [English](./README.en.md) · [下载最新版](https://github.com/qiz7z/QText/releases/latest) · [更新日志](./CHANGELOG.md) · [问题反馈](https://github.com/qiz7z/QText/issues)

QText 是一款**所见即所得的 Markdown 编辑器**。把已有的笔记文件夹拖进窗口，就能直接编辑里面的 `.md` 文件，不用导入，也不用改变原来的目录结构。

比如写一份骑行计划，你可以直接点击表格修改出发时间，勾选已经完成的准备事项。按 `Ctrl+/` 查看对应的 Markdown 源码，再按一次回到排版后的正文。

**月白玻璃界面**　桌面端默认的「清墨」主题用银灰色背景衬托白色纸面。当前文档以悬浮标签标出，侧栏用浅青绿色标记选中的文件。QText 字标采用 Georgia 等书刊风格衬线字体，与正文的字体设置相互独立，无需额外安装字体。

> **版本说明：** 当前源码为 **v1.1.43**，包含未保存关闭提醒、字体设置、查找替换、拖选和长文性能等累计修复，详见[更新日志](./CHANGELOG.md)。下方截图与下载链接保留 **v1.1.0** 发布基线；源码同步不代表已发布对应版本的安装包。

![QText 清墨主题：左侧是笔记文件夹，顶部打开了两篇文档，正文中的骑行计划包含行程表和任务清单](./docs/screenshots/workspace-zh.png)

[试写图中的《周六骑行计划》](./docs/examples/saturday-ride.zh.md) · [浏览更多 Markdown 示例](./guide/public/downloads/QText%20教程工作区/QText-教程示例.md)

## 下载与安装

[QText 1.1.0](https://github.com/qiz7z/QText/releases/tag/v1.1.0) 提供以下 x64 安装包。下载后可用 [SHA-256 校验清单](https://github.com/qiz7z/QText/releases/download/v1.1.0/SHA256SUMS.txt) 核对文件。

| 系统 | 下载 | 安装方式 |
| --- | --- | --- |
| Windows | [安装程序（.exe）](https://github.com/qiz7z/QText/releases/download/v1.1.0/QText-Setup-1.1.0.exe) | 运行安装向导，可选择在资源管理器右键菜单中添加「新建 Markdown 文件」 |
| Debian / Ubuntu | [Debian 软件包（.deb）](https://github.com/qiz7z/QText/releases/download/v1.1.0/qtext_1.1.0_amd64.deb) | 在下载目录运行 `sudo apt install ./qtext_1.1.0_amd64.deb` |
| Arch Linux | [pacman 软件包（.pkg.tar.xz）](https://github.com/qiz7z/QText/releases/download/v1.1.0/qtext-1.1.0-x86_64.pkg.tar.xz) | 在下载目录运行 `sudo pacman -U ./qtext-1.1.0-x86_64.pkg.tar.xz` |

> **Windows 升级前**：如果把笔记放在了 QText 的程序安装目录，请先移出或备份。升级时可能会先运行旧版卸载器。本版安装程序未签名，系统可能提示「未知发布者」。

下载链接返回 404？请先登录有仓库访问权限的 GitHub 账号。此版本未提供 macOS 安装包，可在 Mac 上[从源码构建](./docs/development.md)。

## 标签、独立窗口与分屏

默认使用「智能」模式：在系统文件管理器里双击文件时单独开窗，在 QText 里打开文件时添加标签。再次打开同一文件会回到原来的窗口和标签。

主窗口顶栏右侧依次是侧栏开关、文件浏览器、大纲、全局搜索和设置。点击齿轮，进入「通用 → 窗口 → 文件打开方式」，可以固定使用「多标签」或「独立窗口」。

- **用两块屏幕**：把参考资料的标签拖出窗口，移到另一块屏幕。用完再拖回标签栏。
- **在一块屏幕上对照两篇文档**：右键点击标签，选择「在右侧分屏打开」。左右两栏都能编辑。
- **对照一篇文档的源码和排版**：在富文本正文中右键选择「源码 + 预览」。左侧编辑 Markdown，右侧只读预览，两边滚动时保持在同一段附近。

## 写作、查找与导出

在富文本编辑区点击要插入的位置，再点顶栏右侧的 **键盘图标**。在[常用快捷键](./guide/productivity/shortcuts.md)中点击「表格」或「代码块」即可插入。也可以直接按 `Ctrl+T` 插入 3 × 3 表格，或按 `Ctrl+Shift+K` 插入代码块。

在 **设置 → 键盘快捷键 → 功能说明** 中可以搜索命令、查看用途和当前按键。下表列出 Windows / Linux 默认按键，macOS 上将 `Ctrl` 换成 `Cmd`。

| 想做什么 | 操作 |
| --- | --- |
| [整理笔记](./guide/basics/workspace.md) | 按 `Ctrl+Shift+O` 添加文件夹。一个工作区可以同时显示多个目录，文件仍留在原处。 |
| [插入内容](./guide/editing/slash-command.md) | 在新行输入 `/`，用中文、英文或拼音筛选标题、表格、代码块、LaTeX 公式和 Mermaid 图表。 |
| [跳转到章节](./guide/productivity/outline.md) | 按 `Ctrl+Shift+L` 打开大纲。点击标题跳转，拖动同级标题调整章节顺序。 |
| [查找一段话](./guide/productivity/find-and-replace.md) | `Ctrl+F` 查找当前文档，`Ctrl+Shift+F` 搜索工作区里已经保存的内容。 |
| [找文件或命令](./guide/productivity/command-palette.md) | 按 `Ctrl+P`，输入文件名或操作名称，例如「导出 HTML」。 |
| [审阅草稿](./guide/productivity/review.md) | 选中文字后右键添加批注或修改建议。审阅痕迹以 CriticMarkup 写在原文里，可以逐条接受或拒绝。 |
| [导出 PDF](./guide/output/export-pdf.md) | 按 `Ctrl+Shift+E` 预览分页，调整纸张、字号和页边距，按需添加目录页或书签。 |

还可以导出带目录的[独立 HTML 网页](./guide/output/export-html.md)。需要 Word、EPUB 或 LaTeX 时，请先在本机安装 [Pandoc](./guide/output/export-pandoc.md)。

## 文件与外观

- **本地保存**：按 `Ctrl+S` 保存。QText 会尽量保留未改动部分的 Markdown 写法。若其他程序修改了同一文件，而你还有未保存的编辑，QText 会提示你处理冲突。[保存与恢复](./guide/basics/create-open-save.md)
- **可选同步**：把文件夹加入工作区不会自动上传。需要跨设备使用时，可以单独为指定文件夹配置 WebDAV 或 S3 兼容存储。[配置云同步](./guide/basics/cloud-sync.md)
- **阅读与排版**：内置清墨、暖光、暖夜和四款莫兰迪主题。可跟随系统切换明暗，单独调整正文和代码字体、行距、段距及页宽，也可以加载自定义 CSS。[主题与外观](./guide/customization/themes.md)

## 本地开发

需要 Node.js **22.12.0 或更高版本**，以及 npm。在仓库根目录运行：

```bash
npm ci
npm run dev
```

桌面端基于 Electron、Vite 和 React，编辑器使用 Milkdown Crepe 与 ProseMirror。Android 和 iOS 通过 Capacitor 复用渲染层。

| 命令 | 用途 |
| --- | --- |
| `npm run test:core` | 运行核心回归测试 |
| `npm run build` | 构建桌面端到 `out/`，随后可用 `npm start` 启动 |
| `npm run dist` | 为当前系统打包，输出到 `dist/` |
| `npm run build:mobile` | 构建移动端网页资源到 `dist-mobile/` |

[开发与测试](./docs/development.md) · [架构说明](./docs/architecture.md) · [移动端开发](./docs/mobile.md) · [教程站](./guide/README.md) · [贡献指南](./CONTRIBUTING.md)

反馈问题时请附上系统、QText 版本和复现步骤。安全问题请按 [安全策略](./SECURITY.md) 私下报告。

QText 采用 [MIT 许可证](./LICENSE)。
