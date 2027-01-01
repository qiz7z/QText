# QText

[简体中文](./README.md) · **English** · [Download](https://github.com/qiz7z/QText/releases/latest) · [Changelog](./CHANGELOG.md) · [Issues](https://github.com/qiz7z/QText/issues)

QText is a **WYSIWYG Markdown editor for local files**. Drag a folder of notes into the window and start writing. Your files stay where they are, with no import or conversion step.

Planning a ride? Click a table cell to change the departure time, then check off a task. Press `Ctrl+/` to see how those edits look in the `.md` file. Press it again to return to the formatted page.

**Moon White Glass workspace** — The default Clear Ink desktop theme pairs a silver-gray workspace with a white writing surface. A raised tab marks the active document. The QText wordmark uses Georgia with serif fallbacks, independently of the document font setting. No extra fonts are required.

> **Version note:** The current source version is **v1.1.43**, including accumulated fixes for unsaved-close prompts, font settings, find/replace, drag selection and large-document performance. See the [changelog](./CHANGELOG.md). The screenshots and download links below retain the **v1.1.0** release baseline; a source update does not imply that matching installers have been published.

![QText in Clear Ink: a folder of notes, two open tabs, and a cycling itinerary with a table and checklist](./docs/screenshots/workspace-en.png)

[Try the Saturday ride example from the screenshot](./docs/examples/saturday-ride.en.md)

## Download and install

[QText 1.1.0](https://github.com/qiz7z/QText/releases/tag/v1.1.0) includes the following x64 packages. You can verify your download against the [SHA-256 checksums](https://github.com/qiz7z/QText/releases/download/v1.1.0/SHA256SUMS.txt).

| Platform | Download | Installation |
| --- | --- | --- |
| Windows | [Installer (.exe)](https://github.com/qiz7z/QText/releases/download/v1.1.0/QText-Setup-1.1.0.exe) | Run the installer. You can add a Markdown file entry to the **New** menu in File Explorer. |
| Debian / Ubuntu | [Debian package (.deb)](https://github.com/qiz7z/QText/releases/download/v1.1.0/qtext_1.1.0_amd64.deb) | In the download directory, run `sudo apt install ./qtext_1.1.0_amd64.deb`. |
| Arch Linux | [pacman package (.pkg.tar.xz)](https://github.com/qiz7z/QText/releases/download/v1.1.0/qtext-1.1.0-x86_64.pkg.tar.xz) | In the download directory, run `sudo pacman -U ./qtext-1.1.0-x86_64.pkg.tar.xz`. |

> **Before upgrading on Windows:** If you keep notes in the QText installation directory, move them elsewhere or make a backup first. An upgrade may run the old uninstaller. The Windows installer is unsigned, so Windows may show an unknown publisher warning.

Getting a 404? Sign in to GitHub with an account that has access to the repository. This release does not include a macOS installer. On a Mac, you can [build from source](./docs/development.md).

## Tabs, windows and split views

The default **Smart** mode opens files from your system file manager in separate windows and files from inside QText in tabs. Opening the same file again takes you to its existing window and tab.

The sidebar toggle, file browser, outline, workspace search and settings are grouped at the top right of the main window. To always use **Tabs** or **Windows**, click the gear and go to **General → Window → Open files in**.

- **Two screens:** Drag a reference tab out to a second monitor, then drag it back to the tab bar when you're done.
- **Two documents on one screen:** Right-click a tab and choose **Open in Split (Right)** to edit both documents side by side.
- **Two views of one document:** Right-click in the rich editor and choose **Source + preview**. Edit the source on the left while a read-only preview follows the same passage on the right.

## Write, find and export

Place the cursor in the rich editor and click the **keyboard icon** at the top right. Choose a table or code block from **Quick shortcuts** to insert it. You can also press `Ctrl+T` for a 3 × 3 table or `Ctrl+Shift+K` for a code block.

Go to **Settings → Keyboard → Shortcut guide** to search commands, see what they do and check their current bindings. The table below uses the Windows and Linux defaults. On macOS, use `Cmd` instead of `Ctrl`.

| Task | How |
| --- | --- |
| Organize notes | Press `Ctrl+Shift+O` to add a folder. A workspace can show several folders without moving their files. |
| Insert a block | Type `/` on a new line and search for a heading, table, code block, LaTeX formula or Mermaid diagram. |
| Navigate a long draft | Press `Ctrl+Shift+L` for the outline. Click a heading to jump to it, or drag headings at the same level to reorder sections. |
| Find a passage | Use `Ctrl+F` for the current document or `Ctrl+Shift+F` for saved content across the workspace. |
| Find a file or command | Press `Ctrl+P` and enter a filename or an action such as “Export HTML.” |
| Review a draft | Select text and right-click to add a comment or suggest a change. CriticMarkup keeps suggestions in the source so you can accept or reject them individually. |
| Export a PDF | Press `Ctrl+Shift+E` to preview pagination, adjust page size, font size and margins, and add a contents page or bookmarks. |

You can also export a standalone HTML page with a table of contents. To export Word, EPUB or LaTeX files, install Pandoc separately.

## Files and appearance

- **Saving:** Press `Ctrl+S` to save. The rich editor aims to preserve Markdown in untouched sections. If another program changes a file while you have unsaved edits, QText prompts you to resolve the conflict.
- **Optional sync:** Adding a folder to the workspace does not upload it. Choose the folders you want to sync and connect them to WebDAV or S3-compatible storage.
- **Typography and themes:** Choose Clear Ink, Warm Light, Warm Dark or one of four Morandi themes. Follow the system appearance, set separate writing and code fonts, adjust spacing and page width, or add custom CSS.

## Develop

Use **Node.js 22.12.0 or later** and npm. From the repository root, run:

```bash
npm ci
npm run dev
```

The desktop app uses Electron, Vite and React. Milkdown Crepe and ProseMirror power the editor. Android and iOS share the renderer through Capacitor.

| Command | Purpose |
| --- | --- |
| `npm run test:core` | Run the core regression suite. |
| `npm run build` | Build the desktop app into `out/`. Run `npm start` to launch it. |
| `npm run dist` | Package the app for the current OS into `dist/`. |
| `npm run build:mobile` | Build mobile web assets into `dist-mobile/`. |

[Contributing](./CONTRIBUTING.md) · [Development](./docs/development.md) · [Architecture](./docs/architecture.md) · [Mobile](./docs/mobile.md) · [User guide in Chinese](./guide/README.md)

When reporting a bug, include your operating system, QText version and steps to reproduce. Please report security issues privately as described in [SECURITY.md](./SECURITY.md).

QText is distributed under the [MIT License](./LICENSE).
