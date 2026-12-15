---
title: 下载正确的版本
description: 根据平台（Windows、macOS、Linux、Android）选择 QText 安装包。
---

# 下载正确的版本

<span class="version-badge">适用于 QText v0.13.29（桌面版）</span>

当前 Windows 安装包位于项目的 `dist` 目录。下表中的其他平台文件名仅作示例，实际可用的安装包取决于构建平台。

| 你的设备 | 下载文件 | 不要选错 |
| --- | --- | --- |
| Windows 10/11，64 位 | `QText Setup 0.14.16.exe` | 不要下载 `.blockmap` |
| Apple M1/M2/M3/M4 等芯片 | `QText-0.13.29-arm64.dmg` | 文件名必须包含 `arm64` |
| Intel 芯片 Mac | `QText-0.13.29.dmg` | 文件名不包含 `arm64` |
| Linux（Ubuntu/Debian，64 位） | `qtext_0.13.29_amd64.deb` | 其他发行版见 Linux 安装页 |
| Linux（Arch / Manjaro，64 位） | `qtext-0.13.251-x86_64.pkg.tar.xz` | v0.13.251 起提供，见 Linux 安装页 |
| Android 手机或平板 | `QText-0.12.10.apk` | 不要下载桌面安装包 |

`0.13.29` 本次提供桌面安装包；Android 公开 APK 暂时维持 `0.12.10`。不要因为版本号较小就把 Windows 或 macOS 安装包下载到手机上。

## 查看 Mac 芯片

点击屏幕左上角的苹果菜单，选择“关于本机”：

- “芯片”显示 Apple M1、M2、M3、M4 或更新型号：下载 `arm64.dmg`。
- “处理器”显示 Intel：下载不带 `arm64` 的 `.dmg`。

下载错误架构通常不会损坏文件，但应用可能无法启动，或者系统提示与设备不兼容。

## 识别 Release 中的其他文件

`.blockmap` 和 `latest.yml` 是桌面更新机制使用的元数据，不是安装包。`Source code` 是 GitHub 自动生成的源代码压缩包，也不能直接安装。

下载完成后，继续阅读 [Windows 安装](/getting-started/install-windows)、[macOS 安装](/getting-started/install-macos)、[Linux 安装](/getting-started/install-linux) 或 [Android 安装](/getting-started/install-android)。
