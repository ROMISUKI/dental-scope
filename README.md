# Dental Scope · 32 牙柔光与开髓一体版 / Porcelain-Smooth 32-Tooth & Access Cavity Edition

[简体中文](#简体中文) · [English](#english) · [下载单文件离线版 / Download Offline HTML][release] · [署名与许可 / Credits & Licenses](#credits-and-licenses--署名与许可)

> **v2.0.0 重大更新 / Major Release:** 32 颗恒牙全量重建为瓷感柔光对称牙列并按教材标准比例对齐咬合面；「练习」模式原生整合 **28 颗恒牙开髓教学与练习**（16 阶段车针动画、手绘开髓口自动评级、三维剖切）；自研 `endo-3` 增量差分压缩将全套离线单文件控制在 **54.7 MB**。

| 32 牙瓷感柔光对称牙列 | 开髓三维剖切与 16 阶段动画 | 手绘开髓轮廓自动评级 |
| :---: | :---: | :---: |
| ![32 牙柔光牙列](docs/screenshots/32-teeth-porcelain-arch.png) | ![开髓三维剖切演示](docs/screenshots/access-cavity-3d-section.png) | ![手绘开髓口自动评级](docs/screenshots/access-cavity-practice-rating.png) |

---

## 简体中文

这是 [Dental Scope][upstream] 的非官方教学增强 Fork，由 **段小段（ROMISUKI）** 维护。本版本在保留原版全口颅颌面三维解剖图谱的基础上，完成了**全口 32 颗恒牙的瓷感柔光重建与标准比例排牙**，并将独立的 **28 颗恒牙三维开髓教学与练习模块** 原生整合进「练习」模式，同时支持源码本地开发与**单文件离线 HTML**（中英双语，双击即用）。

### 本次更新亮点（v2.0.0）

1. **全口 32 颗恒牙瓷感柔光重建（图谱与开髓视觉统一）**
   - 基于 ToothFairy3 配对 CBCT 分割标注（`F011` / `F025` / `F037`），采用自适应高斯 SDF 重构（`σ = 0.72 mm`）+ 100 轮 Taubin 保体积平滑，消除 CBCT 层纹与锯齿（网格二面角中位数降至 `1.13°–1.68°`）。
   - 配合 6 轮法线平滑与瓷白牙釉质材质（`#f6f0e4`，微弱清漆高光），彻底告别旧版图谱牙面粗糙、噪点斑驳的质感。
2. **标准恒牙长度与牙弓比例重排、咬合面连贯**
   - 参照 *Wheeler's Dental Anatomy* 与人卫《口腔解剖生理学》（第 8 版）正常恒牙全长及冠宽均值，对 16 对左右对称恒牙进行统一比例标定。
   - 沿平滑对称的上下颌标准牙弓曲线重新排牙，邻面接触紧凑、无错位穿插，构建连续自然的覆𬌗、覆盖及纵𬌗曲线（Curve of Spee）。
3. **「练习」模式新增「开髓教学与练习」（28 颗恒牙）**
   - 顶部「练习」模式支持在 **牙齿辨识练习** 与 **开髓教学与练习** 之间一键切换；探索模式查看单牙详情时也可直接点击 **「进入该牙开髓练习」** 跳转对应牙位。
   - **练习模式**：提供「自由手绘 / 逐点点选」勾画预期开髓口，提交后自动播放示范动画并与教材参考轮廓叠加对比，实时给出 **优 / 良 / 中 / 不合格** 评级及参考覆盖率、越界比例、综合吻合度（IoU）。
   - **教学演示模式**：覆盖 FDI 11–17、21–27、31–37、41–47 共 28 颗恒牙，内置 16 阶段车针开髓动画（裂钻穿髓 → 球钻沿髓室侧壁提拉揭顶 → 修整髓室底）、近远中/颊舌向/水平面三维实时剖切，以及外表/透明/髓腔/拆层四种视图。
4. **`endo-3` 紧凑网格格式（单文件离线体积锐减）**
   - 14 颗左侧开髓模型的 16 阶段索引由全量重复存储改为 **阶段面索引增量差分（diff）**，顶点坐标采用 **16 位平面差分量化（约 0.001 mm 精度）**，并仅对未切割的牙骨质及前牙根牙本质做适度无损观感减面。
   - 14 套高精度开髓模型总体积由 `70.03 MB` 压缩至 **`16.70 MB`（-76.1%）**，最终包含全口 32 牙图谱 + 28 牙开髓教学与练习的完整离线单文件 HTML 仅 **`54.73 MB`**。

### 下载与直接运行（离线单文件版）

1. [直接下载单文件离线 HTML（约 54.7 MB）][download]，或前往 [v2.0.0 发布页][release] 查看 `SHA256SUMS.txt` 与完整更新说明。
2. 下载后直接用新版 **Chrome** 或 **Edge** 双击打开即可使用，无需安装软件、启动服务器或联网。
3. 右上角可随时切换 **中 / EN** 界面语言、**FDI / UNI / PAL** 牙位编号体系与明暗主题。

### 本地开发与自行构建

本仓库 `main` 分支已包含完整的前端源码、柔光 32 牙模型（`public/models/`）、`endo-3` 开髓模型（`public/endo/`）及处理脚本（`tools/`）。

```bash
# 安装依赖（需要 Node.js 22+）
npm install

# 启动本地开发服务器
npm run dev

# 运行类型检查、代码规范检查与全部 327 项单元测试
npm run typecheck
npm run lint
npm test

# 构建常规 Web 站点（输出至 dist/）
npm run build

# 构建单文件离线 HTML（输出至 dist-offline/Dental-Scope-32牙柔光开髓一体版.html）
npm run build:offline
```

> 详细的模型重建参数、排牙指标与压缩对比数据，请参阅 [修改记录-柔光开髓一体版.md](修改记录-柔光开髓一体版.md)。

### 模型范围与教学声明

- 32 颗图谱恒牙与 28 颗开髓恒牙均源自 ToothFairy3 的 CBCT 配对分割标注（`F011`、`F025`、`F037`），经左侧挑选与左右对称镜像后按教材正常恒牙比例拟合进图谱。**本模型不是同一患者的全口重建**，成品及仓库均不含任何原始 CT（NIfTI）或患者隐私数据。
- 牙釉质、牙本质、牙骨质、牙周膜及髓室/根管分界为教学建模估计，未人为补画标注分辨率以下无法分辨的副根管或根尖孔细节。
- CBCT 派生三维网格遵循 **CC BY-NC-SA 4.0**（仅限**非商业**用途）；本应用及开髓评级仅作口腔解剖与牙体牙髓教学参考，**不可用于临床诊断、治疗计划或临床测量**。

---

## English

An unofficial educational fork of [Dental Scope][upstream], maintained by **段小段 (ROMISUKI)**. Building on the upstream interactive 3D head-and-neck dental atlas, **v2.0.0** rebuilds all **32 permanent teeth** into porcelain-smooth bilaterally symmetric meshes proportioned and aligned to textbook standards, and natively integrates an interactive **28-tooth Access Cavity Teaching & Practice** module into the **Practice** mode — available both from source and as a **single-file bilingual offline HTML** viewer.

### What's New in v2.0.0

1. **Porcelain-Smooth 32 Permanent Teeth (Unified Atlas & Endodontic Look)**
   - Rebuilt from paired ToothFairy3 CBCT segmentations (`F011`, `F025`, `F037`) using adaptive Gaussian SDF reconstruction (`σ = 0.72 mm`) and 100 passes of volume-preserving Taubin smoothing, eliminating CBCT slice stair-stepping (median dihedral angle `1.13°–1.68°`).
   - Paired with 6-pass smooth normal shading and porcelain-ivory enamel material (`#f6f0e4`) for a consistent smooth appearance across both the full-arch atlas and endodontic views.
2. **Textbook-Proportioned Arch Alignment & Continuous Occlusal Plane**
   - Calibrated 16 bilaterally mirrored permanent tooth pairs to mean tooth lengths and crown widths from *Wheeler's Dental Anatomy* and People's Medical Publishing House *Oral Anatomy and Physiology (8th ed.)*.
   - Positioned along symmetric upper and lower arch curves with tight interproximal contacts, natural overjet/overbite, and a continuous Curve of Spee.
3. **Integrated Access Cavity Teaching & Practice (28 Permanent Teeth)**
   - **Practice** mode now includes a switcher between **Tooth Identification** and **Access Cavity Practice**; clicking any permanent tooth in Explore mode also provides a direct **Access Cavity Practice** shortcut in the detail panel.
   - **Practice Workflow:** Draw your expected access outline (freehand or point-by-point), watch the step-by-step bur demonstration, and receive an automatic overlay rating (**Excellent / Good / Fair / Needs Work**) with reference coverage, outside ratio, and IoU score.
   - **Teaching Demonstration:** 16-stage bur kinematics (`v1.5.20` clinical motion: fissure bur penetration → round bur lateral pull-stroke unroofing → pulp chamber floor refinement), real-time 3-axis sectioning (mesiodistal, buccolingual, axial), and 4 display modes (surface, translucent, pulp chamber, exploded layers).
4. **Compact `endo-3` Binary Format (-76.1% Access Cavity Payload)**
   - Stores stage 0 full triangle indices and incremental face diffs for stages 1–16, applies 16-bit planar delta-zigzag-varint vertex quantization (~0.001 mm precision), and gently simplifies uncut cementum/radicular dentin layers only.
   - Reduces the 14 high-resolution endodontic models from `70.03 MB` to **`16.70 MB`**, keeping the complete all-in-one standalone offline HTML (32-tooth atlas + 28-tooth access cavity module) at **`54.73 MB`**.

### Download and Run Offline

1. [Download the standalone offline HTML (~54.7 MB)][download], or visit the [v2.0.0 release page][release] for `SHA256SUMS.txt` and release notes.
2. Open the downloaded HTML directly in a modern version of **Chrome** or **Edge**. No installation, local server, or internet connection is required.
3. Use the top bar to switch between **中文 / English**, **FDI / Universal / Palmer** numbering, and light/dark themes.

### Development & Local Build

The `main` branch includes the complete web application source, porcelain-smooth 32-tooth models (`public/models/`), compact `endo-3` endodontic models (`public/endo/`), and geometry/packaging scripts (`tools/`).

```bash
npm install
npm run dev           # Local dev server
npm run typecheck     # TypeScript check
npm run lint          # ESLint check
npm test              # Vitest unit tests (327 tests)
npm run build         # Standard web build -> dist/
npm run build:offline # Standalone single-file HTML -> dist-offline/
```

### Scope & Educational Disclaimer

- Tooth and pulp geometry is derived from paired ToothFairy3 CBCT labels (`F011`, `F025`, `F037`), bilaterally mirrored and scaled to textbook proportions for teaching. This is **not** a full-mouth reconstruction of a single patient, and no raw CT volumes (NIfTI) are included.
- Tissue boundaries (enamel, dentin, cementum, periodontal ligament) and chamber/canal partitions are educational estimates.
- CBCT-derived meshes are distributed for **noncommercial** use under **CC BY-NC-SA 4.0**. The viewer and practice grading are for educational reference only — not for clinical diagnosis, treatment planning, or measurement.

---

## Credits and licenses / 署名与许可

| Source / 来源 | Contribution and license / 用途与许可 |
| --- | --- |
| [Dental Scope][upstream] · Yoseph and contributors / 原项目作者与贡献者 | Upstream 3D web application and educational content / 原站三维应用与教学内容。Code / 代码：[MIT](LICENSE)；educational text and adapted translations / 教学文字与适配译文：[CC BY-SA 4.0][by-sa]。See [CREDITS.md](CREDITS.md) and [docs/assets.md](docs/assets.md). |
| [ToothFairy3 · Ditto](https://ditto.ing.unimore.it/toothfairy3/) · [Grand Challenge](https://toothfairy3.grand-challenge.org/dataset) | Paired CBCT segmentation labels (`F011`, `F025`, `F037`) used to derive the tooth, pulp, and access cavity meshes / 生成牙体、牙髓及开髓网格所用的 CBCT 配对分割标注。Derived meshes / 派生网格：[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)（详见 [TOOTHFAIRY3-LICENSE.md](TOOTHFAIRY3-LICENSE.md)）。 |
| [BodyParts3D · DBCLS](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) · [3.0 mirror](https://github.com/Kevin-Mattheus-Moerman/BodyParts3D) | Retained atlas geometry, including jaws and skull / 沿用的颌骨、颅骨等图谱模型：[CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en)。[Database paper / 数据库论文](https://academic.oup.com/nar/article/37/suppl_1/D782/1000752)。 |
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) · Lluís Vinent and contributors / 贡献者 | Source for selected nerve and vessel paths fitted by upstream Dental Scope / 上游拟合部分神经血管路径来源：[CC BY-SA 4.0][by-sa]。 |
| 段小段（ROMISUKI） | Gaussian SDF porcelain-smooth mesh reconstruction, textbook arch alignment, 28-tooth Access Cavity teaching & practice integration, `endo-3` binary compression, and bilingual offline packaging / 瓷感柔光重建、标准牙弓比例排牙、28 牙开髓教学与练习整合、`endo-3` 压缩格式及中英离线单文件打包。 |

**Bundled libraries / 随 HTML 分发的库（MIT）:** [React, React DOM & Scheduler](https://github.com/facebook/react), [Three.js](https://threejs.org/), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), [Zustand](https://github.com/pmndrs/zustand), [meshoptimizer decoder / 解码器](https://github.com/zeux/meshoptimizer).

**Bundled fonts / 随 HTML 分发的字体（[SIL OFL 1.1](https://openfontlicense.org/)）:** [Inter Tight](https://fonts.google.com/specimen/Inter+Tight), [JetBrains Mono](https://www.jetbrains.com/lp/mono/), [Source Serif 4](https://github.com/adobe-fonts/source-serif), packaged via [Fontsource](https://fontsource.org/).

**Data and teaching references / 数据与教学引用:** [ToothFairy3 MICCAI 2026 paper](https://papers.miccai.org/miccai-2026/1066-Paper0853.html), [CVPR 2025](https://doi.org/10.1109/CVPR52734.2025.00494), [IEEE Access 2024](https://doi.org/10.1109/ACCESS.2024.3408629), [Medical Image Analysis 2026](https://doi.org/10.1016/j.media.2026.104095), [Monsarrat et al.](https://doi.org/10.1371/journal.pone.0165329), [Al-Qudah et al.](https://doi.org/10.1038/s41598-023-34134-7), *Wheeler's Dental Anatomy, Physiology and Occlusion*, and People's Medical Publishing House *《口腔解剖生理学》第 8 版* / *《牙体牙髓病学》*.

The full license texts and source notices are also bundled inside **About → Licenses / Sources** in the HTML viewer and in [public/endo/notices.txt](public/endo/notices.txt).

[download]: https://github.com/ROMISUKI/dental-scope/releases/download/tf3-32-endo-v2.0.0/Dental-Scope-32-Smooth-Endo-v2.0.0.html
[release]: https://github.com/ROMISUKI/dental-scope/releases/tag/tf3-32-endo-v2.0.0
[upstream]: https://github.com/Yoosseph/dental-scope/tree/dc5b454bb678971fef8e7f0b343c0c95771f8078
[by-sa]: https://creativecommons.org/licenses/by-sa/4.0/
