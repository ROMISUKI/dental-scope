# Dental Scope · 32-Tooth CBCT Offline Edition

[English](#english) · [简体中文](#简体中文) · [Credits and licenses / 署名与许可](#credits-and-licenses--署名与许可)

## English

An unofficial fork of [Dental Scope][upstream], maintained by 段小段 (ROMISUKI). This edition replaces the outer tooth and pulp models at all **32 permanent tooth positions** with geometry derived from ToothFairy3 CBCT segmentations. The soft-light rendering smooths the appearance of the tooth surfaces and tissue boundaries without changing the meshes.

### Download and use

1. [Download the standalone HTML (about 27 MB)][download], or visit the [v1.0.0 release page][release] for the checksum and release notes.
2. Open the downloaded file in a recent version of Chrome or Edge. No installation, local server or internet connection is required to use the viewer.
3. Choose **English** or **中文** in the top-right language menu. Select a tooth to explore its layers and pulp, or use the section controls to inspect a cross-section.

The offline viewer also includes tooth search and numbering, five dissection levels, tissue separation, camera presets, a guided tour and a quiz.

### What the models represent

- **F011** supplies 27 tooth positions; **F037** supplies FDI **18, 28, 33, 38 and 48**. Each tooth and its pulp come from paired labels for the same tooth. No raw CT scans or segmentation files are included.
- The teeth are fitted into the upstream atlas. This is **not** a full-mouth reconstruction of one patient. Enamel, dentin, cementum, periodontal ligament and the display boundary between the pulp chamber and canals are modeled estimates; unresolved branches and apical foramina were not invented.
- The CBCT-derived models are shared for **noncommercial** use under CC BY-NC-SA 4.0. The viewer is for education, not diagnosis, treatment planning or clinical measurement.

The `main` branch retains the upstream web application code. The CBCT offline edition is the **HTML release asset**, not the automatically generated GitHub “Source code” archives. For the upstream web application and its build instructions, see the [original README][upstream-readme].

## 简体中文

这是 [Dental Scope][upstream] 的非官方 Fork，由 **段小段（ROMISUKI）** 维护。本版用 ToothFairy3 的 CBCT 分割标注，替换了 **32 颗恒牙**的牙体外形与牙髓模型。柔光处理让牙面和组织交界的视觉过渡更平滑，不改变原网格。

### 下载与使用

1. [下载单文件 HTML（约 27 MB）][download]，或在 [v1.0.0 发布页][release]查看校验值和版本说明。
2. 下载后用新版 Chrome 或 Edge 打开。查看模型无需安装软件、启动本地服务器或联网。
3. 右上角可切换 **English** 或 **中文**。选择一颗牙后，可逐层观察内部结构和牙髓，也可以用剖切控件查看截面。

离线版还保留牙位搜索与编号切换、五级解剖、组织分离、预设视角、导览和测验。

### 模型范围与限制

- **F011** 提供 27 颗牙，**F037** 提供 FDI **18、28、33、38、48**。每颗牙的牙体和牙髓取自同一颗牙的配对标注；成品不附原始 CT 或分割文件。
- 将牙齿放入原图谱是为了教学展示，**不是同一患者的全口重建**。釉质、牙本质、牙骨质、牙周膜，以及髓室与根管的显示分界均为建模估计；未补画标注中无法分辨的细支或根尖孔。
- CBCT 派生模型按 CC BY-NC-SA 4.0 分享，供**非商业**使用。应用仅供教学，不用于诊断、治疗计划或临床测量。

`main` 保留原站应用代码。CBCT 离线版请下载 Releases 中的 **HTML 附件**；GitHub 自动生成的「Source code」压缩包不是这个离线版本。原站开发与构建方式见[上游原 README][upstream-readme]。

## Credits and licenses / 署名与许可

| Source / 来源 | Contribution and license / 用途与许可 |
| --- | --- |
| [Dental Scope][upstream] · Yoseph and contributors / 原项目作者与贡献者 | Upstream web application and educational content / 原站应用与教学内容。Code / 代码：[MIT](LICENSE)；educational text and adapted translations / 教学文字与适配译文：[CC BY-SA 4.0][by-sa]。See [upstream credits](CREDITS.md) and [asset notes](docs/assets.md) / 详见上游署名及素材说明。 |
| [ToothFairy3 · Ditto](https://ditto.ing.unimore.it/toothfairy3/) · [Grand Challenge](https://toothfairy3.grand-challenge.org/dataset) | Paired CT segmentation labels used to derive the tooth and pulp meshes / 生成牙体和牙髓网格所用的 CBCT 配对分割标注。Derived meshes / 派生网格：[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。 |
| [BodyParts3D · DBCLS](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) · [3.0 mirror used upstream / 上游采用的 3.0 镜像](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D) | Retained atlas geometry, including jaws and skull / 沿用的颌骨、颅骨等图谱模型：[CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en)。[Database paper / 数据库论文](https://academic.oup.com/nar/article/37/suppl_1/D782/1000752)。 |
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) · Lluís Vinent and contributors / 贡献者 | Source for selected nerve and vessel paths fitted by upstream Dental Scope / 上游 Dental Scope 用于拟合部分神经血管路径的来源：[CC BY-SA 4.0][by-sa]。 |
| 段小段（ROMISUKI） | Mesh extraction, smoothing, display layers, atlas fitting, bilingual offline packaging and rendering adjustments / 网格提取与平滑、显示分层、图谱适配、中英离线打包与渲染调整。 |

**Bundled libraries / 随 HTML 分发的库（MIT）:** [React, React DOM & Scheduler](https://github.com/facebook/react), [Three.js](https://threejs.org/), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), [Zustand](https://github.com/pmndrs/zustand), [meshoptimizer decoder / 解码器](https://github.com/zeux/meshoptimizer).

**Bundled fonts / 随 HTML 分发的字体（[SIL OFL 1.1](https://openfontlicense.org/)）:** [Inter Tight](https://fonts.google.com/specimen/Inter+Tight), [JetBrains Mono](https://www.jetbrains.com/lp/mono/), [Source Serif 4](https://github.com/adobe-fonts/source-serif), packaged via [Fontsource](https://fontsource.org/) / 通过 Fontsource 打包。

**Data and teaching references / 数据与教学引用:** [ToothFairy3 dataset paper / 数据论文](https://papers.miccai.org/miccai-2026/1066-Paper0853.html), [CVPR](https://doi.org/10.1109/CVPR52734.2025.00494), [IEEE Access](https://doi.org/10.1109/ACCESS.2024.3408629), [additional challenge citation / 挑战页补充引用](https://doi.org/10.1016/j.media.2026.104095), and the upstream canal-count references / 上游根管计数参考：[Monsarrat et al.](https://doi.org/10.1371/journal.pone.0165329) and [Al-Qudah et al.](https://doi.org/10.1038/s41598-023-34134-7).

The full license texts and source notices are in **About → Licenses / Sources** in the HTML. The [release notes][release] also credit the tools used only for processing, building and testing. / 完整许可正文与来源见 HTML 内「**关于 → 许可／来源**」；仅用于处理、构建和验收的工具另列于[发布说明][release]。

[download]: https://github.com/ROMISUKI/dental-scope/releases/download/tf3-32-offline-v1.0.0/Dental-Scope-ToothFairy3-32-Offline.html
[release]: https://github.com/ROMISUKI/dental-scope/releases/tag/tf3-32-offline-v1.0.0
[upstream]: https://github.com/Yoosseph/dental-scope/tree/dc5b454bb678971fef8e7f0b343c0c95771f8078
[upstream-readme]: https://github.com/Yoosseph/dental-scope/blob/dc5b454bb678971fef8e7f0b343c0c95771f8078/README.md
[by-sa]: https://creativecommons.org/licenses/by-sa/4.0/
