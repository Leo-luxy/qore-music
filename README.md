<div align="center">

# [Qore Music (Android)](https://github.com/liupoxiao/qore-music/tree/android)

<img src="./app/src/main/res/drawable/logo.png" width="112px" style="border-radius:24px"/>

### Apple Music 液态玻璃风格的多音源 Android 原生音乐客户端

![Android 12+](https://img.shields.io/badge/Android-12%2B-3DDC84?logo=android&logoColor=white)
![Jetpack Compose](https://img.shields.io/badge/UI-Jetpack%20Compose-4285F4?logo=jetpackcompose&logoColor=white)
![Version](https://img.shields.io/badge/Version-1.0.0-FA233B)
![License](https://img.shields.io/badge/License-GPLv3-orange)

[桌面端 (Electron) → `main` 分支](https://github.com/liupoxiao/qore-music/tree/main) · [问题反馈 (Issues)](https://github.com/liupoxiao/qore-music/issues)

</div>

---

## 项目简介

**Qore Music Android 版**（包名 `com.qoremusic.app`）基于 [MeiloX](https://github.com/MeiloX/MeiloX) 开源原生架构打造，采用 **Jetpack Compose + Glasmio** 实现 iOS 26 Apple Music 级别的实时液态玻璃折射与物理弹簧交互，开箱预装 **QQ 音乐**（默认首选）与 **网易云音乐** 双音源，带来丝滑的原生听歌与逐字歌词体验。

> 本项目为非官方个人开源项目，不隶属于任何音乐平台或 Apple；项目本身不提供音乐资源，音乐内容及相关版权归其各自权利人所有。

---

## 核心特性

- **原生 Liquid Glass 液态玻璃界面**：基于 Android 12+ 原生 AGSL 着色器实时渲染液态玻璃折射、高光边缘、底栏滚动折叠变形与物理阻尼回弹，支持浅色 / OLED 纯黑深色主题与动态专辑流体背景。
- **开箱预装双音源**：
  - **QQ 音乐（默认首选）**：内置 [MeiloX-QQMusic-Source](https://github.com/MeiloX/MeiloX-QQMusic-Source) 音源组件，支持 QQ 扫码 / 网页登录、微信网页登录、个性推荐、巅峰榜、歌单、我喜欢、无损音质与歌词。
  - **网易云音乐**：支持手机号（密码/验证码）、扫码登录、Cookie 导入，以及内置桌面端 **QQ / 微信网页登录**。
  - 支持在「设置 → 通用 → 音源管理」导入与管理更多 `.meisource` 自定义音源。
- **动态效果帧率性能调节**：
  - 在「设置 → 通用 → 性能 → 动态效果帧率」提供三档实时切换（无需重启）：
    - **节能 (30fps)**：降低动态背景刷新率，减少发热与耗电；
    - **标准 (60fps)**：流畅与续航均衡，稳定 60fps 渲染；
    - **高性能 (无限制)**：解除帧率节流上限，主动向系统请求屏幕原生最高刷新率（90Hz / 120Hz / 144Hz）。
- **高质量逐字歌词与歌词共享**：
  - 支持多源逐字歌词与多语言翻译渲染；
  - 内置 [Lyricon](https://github.com/tomakino/lyricon)、[SuperLyricApi](https://github.com/HChenX/SuperLyricApi) 与 [ColorOS Live Lyrics Bridge](https://github.com/Andrea-lyz/ColorOS-Live-Lyrics-Bridge) 歌词共享接口（可在「设置 → 歌词设置 → 歌词共享」中管理）。
- **完整音乐播放能力**：搜索歌曲 / 专辑 / 歌手 / 歌单、播放队列、随机与循环、播放历史、本地缓存与下载、桌面/通知栏媒体控制与全屏流体播放器。

---

## 本地构建

### 环境要求

- **JDK 21+**
- **Android SDK 37.1** 与 **NDK 27.1.12297006**（Gradle 将按需自动配置）

### 编译命令

使用 Maven 预编译的 Glasmio 依赖（无需额外克隆 Glasmio 源码）：

```bash
# 编译 R8 优化版 Release APK（推荐，实测帧率显著高于 Debug 版）
./gradlew :app:assembleRelease -Pglasmio.source=false -Pglasmio.version=latest.release

# 或编译 Debug APK
./gradlew :app:assembleDebug -Pglasmio.source=false -Pglasmio.version=latest.release
```

> Windows PowerShell 下请为 `-P` 参数加上双引号：`"-Pglasmio.source=false" "-Pglasmio.version=latest.release"`。

构建产物位于：
- Release：`app/build/outputs/apk/release/app-release.apk`
- Debug：`app/build/outputs/apk/debug/app-debug.apk`

---

## 开源致谢

本项目的原生界面、多音源架构、QQ 音乐登录与歌词能力离不开以下优秀开源项目，衷心感谢各位作者与贡献者：

- [MeiloX](https://github.com/MeiloX/MeiloX)：上游原生 Android 客户端、多音源架构与核心实现（GPLv3）；
- [MeiloX-QQMusic-Source](https://github.com/MeiloX/MeiloX-QQMusic-Source)：QQ 音乐登录与曲库音源组件；
- [Mei](https://github.com/ljyh223/Mei)：上游 Android 项目与基础能力（Apache-2.0）；
- [MeloX](https://github.com/youshen2/MeloX)：iOS 版参考实现与产品方向（GPLv3）；
- [Glasmio](https://github.com/NEORUAA/Glasmio)：高质量的 Android 液态玻璃与 iOS 风格动画库（Apache-2.0）；
- [amll-ttml-db](https://github.com/Steve-xmh/amll-ttml-db)：高质量逐字歌词数据；
- [accompanist-lyrics-ui](https://github.com/6xingyv/accompanist-lyrics-ui)：歌词模型与渲染组件；
- [Lyricon](https://github.com/tomakino/lyricon) / [SuperLyricApi](https://github.com/HChenX/SuperLyricApi) / [ColorOS Live Lyrics Bridge](https://github.com/Andrea-lyz/ColorOS-Live-Lyrics-Bridge)：系统级歌词共享接口。

---

## 许可证与免责声明

- 本分支主体代码依据上游项目遵循 [GNU General Public License v3 (GPLv3)](LICENSE) 开源发布，第三方组件归属与许可证详见 [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES)。
- 本项目仅供学习、研究与个人使用。使用本项目访问第三方音乐服务时，请遵守当地法律法规及各平台服务条款。
