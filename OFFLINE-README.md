# Dental Scope · ToothFairy3 32 牙版

## 使用

用新版 Windows Chrome 或 Edge 打开 `Dental-Scope-ToothFairy3-32牙版.html`。无需安装、账号、本地服务器或联网。可以将这个 HTML 单独复制到其他电脑；不要把它当成网页快捷方式。

- 默认中文，可在右上角切换 English。浏览器会在可用时保存语言、主题、牙位编号和测验进度。
- 拖动旋转，右键拖动平移，滚轮缩放；单击结构选择，双击聚焦。
- 用搜索找牙齿或结构，例如 `牙齿42`、`第一磨牙`、`下牙槽神经`、`fdi 36`。
- 选择一颗牙后点击“观察这颗牙的内部”，可逐层显示、分离组织层或剖切。
- 全口场景支持图层、分解平铺、牙列发育、神经、血管、鼻旁窦与下颌运动；测验和导览保留。
- “关于”中的指南、牙齿/结构阅读页、来源说明和许可已内嵌。GitHub、原始论文和其他外部网站链接仍需联网，但不是运行依赖。

## 范围与限制

基于原项目提交 `dc5b454bb678971fef8e7f0b343c0c95771f8078`，沿用原 React / Three.js 引擎，32 颗恒牙均使用配对牙体与牙髓标注；组织分层为估计。未套用示意根管或按典型数量分管。

- 18、28、33、38、48 来自 F037，其余 27 颗来自 F011。模型和阅读页逐牙显示病例来源。
- 不把原站拟合的牙面标记套到扫描牙；保留五个牙面视角、组织分层、剖切与对应导览。
- CBCT为0.3 mm标注。加强平滑保留源分割中可见的管腔、环路和根尖，不保证源数据已经显示所有细支或真实根尖孔。牙体仅等比例放入原图谱，不是该患者的全口重建；不可据此测量临床尺寸、咬合或牙根与神经/上颌窦关系。

本模型仅供教学，内部牙体组织、部分神经血管、发育过程和关节运动包含近似/示意建模。中文译文与原文仍为待专业审核的教学草稿，不可用于诊断、治疗计划或临床决策。参考文献题名保留原文，方便追溯。

复制、重命名文件或换浏览器后，浏览器对本地文件存储的隔离规则可能使原偏好不再显示。无 WebGL 或禁用硬件加速的设备可能无法正常运行，低性能设备可关闭标签、减少同时显示的图层。

## 构建

需要 Node.js 24 和 npm。解压源码后在源码目录运行。构建使用已有 TypeScript 6，并保持原严格检查配置；未跳过类型检查。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run typecheck:tests
npm run lint
npm run build:offline
```

输出位于 `dist-offline/`，只有一个 HTML 文件。构建不依赖 Git 历史；原项目来源记录在 `offline-source.json`。模型、字体、脚本、样式及阅读页全部内嵌，运行时分析统计已移除。原项目普通网站构建仍可用 `npm run build`。

源码压缩包保留全部构建/测试源码和模型，不附带上游体积较大的历史牙面评审截图；这些截图不参与构建或测试。

## 实际文件验收

```powershell
node tools/verify-offline.mjs
# 也可检查复制后的交付文件：
node tools/verify-offline.mjs "D:\交付\Dental-Scope-ToothFairy3-32牙版.html"
```

验收程序调用本机已安装的 Chrome 和 Edge，在独立测试环境中以 `file://` 打开文件，并将网络设为离线；不会读取用户浏览器账号。保留真实 WebGL 绘制，逐颗检查32牙的状态提示、实际组织和已核验的三角形数量，并运行双语界面、解剖、测验、导览与阅读页流程。结果和截图位于 `qa-results/offline-文件哈希前缀/`。

`references/toothfairy3-geometry-verification.json` 记录实际压缩GLB的封闭实体、体积及完整牙髓连通/环路检查。旧图谱牙面单测另使用 `references/upstream-manifest.json` 保留原有断言；新增 ToothFairy3 单测直接检查本版实际清单和已核验模型，防止将旧标记当成扫描真值。

重新从原始病例提取还需要 `tools/toothfairy3.py` 所用的 nibabel、numpy、scipy、scikit-image、trimesh 环境、原始配对 NIfTI 以及原站资产基线；它们不是最终HTML的运行依赖。生成源包络、布尔分层和几何验收分别由 `tools/toothfairy3.py`、`tools/build-toothfairy3.mjs`、`tools/verify-toothfairy3-geometry.mjs` 完成。不满足校验的牙会留作待替换，而不是伪造通过。

从 27 牙工作副本续补最后五牙时，保留原 `qa-results/toothfairy3/integration/`，设置 `TF3_ATLAS_BASELINE` 为原站源码目录及 `TF3_CASE=F037`，用 `compare --case F037 --labels-only <分割标注文件> --teeth 18 28 33 38 48` 生成中间资产，再执行 `node tools/build-toothfairy3.mjs 18 28 33 38 48`。中间资产和病例文件不随源码 ZIP 分发。

## 署名与许可

- 原项目：[Dental Scope](https://github.com/Yoosseph/dental-scope)，Yoseph 与贡献者，代码 MIT。
- ToothFairy3派生模型：**CC BY-NC-SA 4.0，非商业使用**。完整署名、引用、许可差异处理和数据边界见 `TOOTHFAIRY3-LICENSE.md`，同时内嵌于成品许可页。
- 离线中英双语适配 / 署名：段小段。适配代码沿用 MIT；翻译文字沿用 CC BY-SA 4.0。
- BodyParts3D：© The Database Center for Life Science，模型 CC Attribution-Share Alike 2.1 Japan。
- 部分神经血管参考 Z-Anatomy，CC BY-SA 4.0。
- 原始许可、贡献者和素材说明保留于 `LICENSE`、`CREDITS.md`、`docs/assets.md`，第三方代码与字体许可亦内嵌于 HTML 的许可阅读页。
