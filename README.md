# EraTW Pocket · 介绍站

[线上页面](https://37ng17fp2m9rvc3zot7.traesite.cn) ｜ [eratw-pocket](https://github.com/Poboking/eratw-pocket) ｜ [Kotera](https://github.com/Poboking/Kotera)

EraTW 是一个以《东方 Project》为背景的文字类同人游戏系列。本仓库是它的 Android 移植版 EraTW Pocket 的介绍与下载页：完整游戏内容随安装包提供，无需模拟器，也不用连接电脑，安装后即可开始，存档留在手机里。

本仓库是纯静态 HTML / CSS / JavaScript，无构建步骤，无外部 CDN、外部字体与热链图片；排版按同人志装帧处理（封面、目录、頒布页、藏书票、版权页、附録），配色取自「永远亭 · 月竹」。

![EraTW Pocket 首页](assets/screenshot.png)

## 页面包含

- **封面**：竖排标题、月下竹影与兔影，票根式下载组件
- **目录**：六章功能索引与两张插页
- **頒布页**：最新 APK 的 GitHub 直链、国内镜像、SHA-256 复制与安装凡例
- **藏书票**：eratw-pocket 与 Kotera 两个项目入口
- **版权页**：常见问题与版本信息
- **附録**：站点与玩家统计（两张图、六项读数）

## 目录结构

```
.
├── index.html            页面结构
├── styles.css            全部样式（含自托管字体声明）
├── app.js                统计拉取、图表绘制、复制与显现
├── assets/
│   └── screenshot.png    首页预览图
├── fonts/
│   ├── shs-regular.subset.woff2
│   ├── shs-semibold.subset.woff2
│   └── LICENSE.txt       思源宋体 SIL OFL 1.1 许可
└── tools/
    └── subset-font.py    按页面用字重新生成字体子集
```

## 本地预览

直接打开 `index.html` 即可；统计接口在 `file://` 下可能受限，用本地服务器更接近线上：

```bash
python -m http.server 8080
```

然后访问 `http://localhost:8080/`。

## 字体

页面正文使用思源宋体（Source Han Serif SC）子集，避免 Android 上 serif 回落黑体。字体文件是构建产物，不手工编辑；改动文案后重新生成：

```bash
# 源字体约 24 MB/字重，不入库，按需下载
curl -L -o /tmp/SourceHanSerifSC-Regular.otf \
  https://github.com/adobe-fonts/source-han-serif/raw/release/OTF/SimplifiedChinese/SourceHanSerifSC-Regular.otf
curl -L -o /tmp/SourceHanSerifSC-SemiBold.otf \
  https://github.com/adobe-fonts/source-han-serif/raw/release/OTF/SimplifiedChinese/SourceHanSerifSC-SemiBold.otf

python tools/subset-font.py \
  --regular /tmp/SourceHanSerifSC-Regular.otf \
  --semibold /tmp/SourceHanSerifSC-SemiBold.otf
```

脚本会扫描 `index.html`、`styles.css`、`app.js` 中实际出现的字符，只保留对应字形。思源宋体以 SIL Open Font License 1.1 授权，见 `fonts/LICENSE.txt`。

## 版本与下载数据

封面与下载区里的版本号、文件名、大小、SHA-256 与镜像链接是手写值，发新版本时需要同步更新 `index.html` 中的这几处：

- 票根（封面）与頒布页的 APK 直链
- 版本号、`versionCode`、包体大小
- SHA-256 完整值与移动端短形式
- 国内镜像地址

版本以 [GitHub Releases](https://github.com/Poboking/eratw-pocket/releases) 为准。

## 统计

统计区读取 `https://eratw-android.asia/site/stats`，浏览与下载点击上报到 `/site/hit`。浏览器侧只保存随机生成的匿名标识与去重状态（`localStorage`），不采集设备信息。接口协议属于既有服务，改动页面时请保持字段不变。

## 部署

把 `index.html`、`styles.css`、`app.js` 与 `fonts/` 原样上传到任意静态托管即可，无需构建。当前线上版本由 Trae 部署托管。

## 声明

本站为玩家自发的非官方介绍页，与上海アリス幻樂団、EraTW 原作者及画蛇添足版作者无隶属关系。東方Project 及相关角色归上海アリス幻樂団所有；EraTW 相关权利归其原作者所有。请在遵守原作使用规约的前提下体验。
