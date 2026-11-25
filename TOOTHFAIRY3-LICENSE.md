# ToothFairy3-derived anatomy / ToothFairy3 派生模型

The tooth envelopes, matched pulp surfaces, and access cavity preparation models in `public/models/` and `public/endo/` are derived from paired ToothFairy3 CBCT segmentations from cases **F011**, **F025**, and **F037**, provided by the ToothFairy3 dataset contributors via Ditto, University of Modena and Reggio Emilia, in collaboration with Radboud University.

- Official source: https://ditto.ing.unimore.it/toothfairy3/
- Dataset paper: https://papers.miccai.org/miccai-2026/1066-Paper0853.html
- Applied use conditions: **CC BY-NC-SA 4.0**, https://creativecommons.org/licenses/by-nc-sa/4.0/
- Attribution / adaptation: 段小段 (ROMISUKI). Changes include paired-label extraction, adaptive Gaussian SDF reconstruction and Taubin smoothing, bilateral mirroring and textbook-proportioned arch alignment, estimated tissue/display partitions, 16-stage access cavity simulation, `endo-3` binary compression, and offline packaging.

The archive metadata identifies CC BY-SA 4.0, while the official dataset portal and challenge identify CC BY-NC-SA. This edition follows the official portal's **CC BY-NC-SA 4.0** notice and does not assert commercial rights. Share adaptations under the applicable share-alike conditions. The MIT software licence (`LICENSE`) applies to application source code and does not relicense these CBCT-derived meshes.

本版 `public/models/` 与 `public/endo/` 中的牙体包络、牙髓及开髓预备网格来自 ToothFairy3 数据集 `F011`、`F025`、`F037` 的同牙配对 CBCT 分割标注。所有派生模型遵守 **CC BY-NC-SA 4.0**（非商业、署名、相同方式共享），不因软件源码采用 MIT 而获得模型的商业使用权。原站保留的颅颌骨等图谱模型继续适用各自原有许可。

## Limitations / 范围与声明

All 32 permanent tooth positions in the atlas and 28 permanent teeth in the Access Cavity module are derived from selected left-side paired CBCT segmentations bilaterally mirrored and scaled to textbook permanent tooth proportions (*Wheeler's Dental Anatomy* and 人卫《口腔解剖生理学》第 8 版). Original skull, jaws, gums, neurovascular context, and developmental scenes are not a ToothFairy3 reconstruction. This is **not** a full-mouth reconstruction of a single patient and does not establish patient-specific occlusion, nerve connections, root-to-sinus distances, or clinical dimensions.

The 0.3 mm segmentation has no independent enamel, dentin, cementum, or periodontal ligament labels. Tissue boundaries and the chamber/canal display partition are educational estimates. Smoothing cannot recover unresolved accessory canals or apical foramina. All content and access cavity ratings remain educational references and are not intended for clinical diagnosis or treatment decisions.

原始 NIfTI 体积与患者 CT 影像不随本仓库或离线单文件分发；分发文件不含任何登录信息或凭据。

## Citations

1. Lumetti, L., Tan, Z. Q., Borghi, L., van Nistelrooij, N., Rosati, G., Addison, O., Li, Y., Vinayahalingam, S., Grana, C., & Bolelli, F. (2026). *ToothFairy3: Scaling CBCT Maxillofacial Segmentation to 77 Classes with U-Mamba2*. MICCAI 2026. https://papers.miccai.org/miccai-2026/1066-Paper0853.html
2. Bolelli, F., Marchesini, K., van Nistelrooij, N., Lumetti, L., Pipoli, V., Ficarra, E., Vinayahalingam, S., & Grana, C. (2025). *Segmenting Maxillofacial Structures in CBCT Volumes*. CVPR. https://doi.org/10.1109/CVPR52734.2025.00494
3. Lumetti, L., Pipoli, V., Bolelli, F., Ficarra, E., & Grana, C. (2024). *Enhancing Patch-Based Learning for the Segmentation of the Mandibular Canal*. IEEE Access. https://doi.org/10.1109/ACCESS.2024.3408629
4. [ToothFairy3 Challenge](https://toothfairy3.grand-challenge.org/dataset). Additional citation listed by the challenge: Bolelli, F., Lumetti, L., van Nistelrooij, N., et al. (2026). *Multi-structure segmentation in CBCT volumes: The ToothFairy2 challenge*. Medical Image Analysis. https://doi.org/10.1016/j.media.2026.104095
