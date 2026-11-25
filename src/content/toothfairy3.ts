import type { Manifest } from '../anatomy/types.ts';
import type { Lang } from '../i18n/lang.ts';

export function replacementLabel(manifest: Manifest, lang: Lang): string | undefined {
  const edition = manifest.replacement;
  if (edition?.status === 'complete') return lang === 'zh' ? 'ToothFairy3 · 32/32 牙已替换' : 'ToothFairy3 · 32/32 teeth replaced';
  return edition ? lang === 'zh' ? `ToothFairy3 部分替换 · ${edition.completed.length}/32 牙` : `ToothFairy3 partial · ${edition.completed.length}/32 teeth` : undefined;
}

export function toothSourceNotes(manifest: Manifest, lang: Lang, fdi?: number): string[] {
  const edition = manifest.replacement;
  if (!edition) return [];
  const chinese = lang === 'zh';
  if (fdi !== undefined) {
    const scan = manifest.teeth[String(fdi)]?.scan;
    return scan ? chinese ? [
      `已替换：ToothFairy3 ${scan.case}，配对标签 ${scan.toothLabel} / ${scan.pulpLabel}，0.3 mm。`,
      '牙体和整段牙髓来自同一颗牙并经过平滑；未按教科书数量补画或拆分根管。釉质、牙本质、牙骨质、牙周膜及髓室/根管显示分界均为估计。',
      '整体等比例放入原图谱，非同一患者全口。典型根/根管数量不代表此样本；CBCT未分辨的细支和根尖孔未补造。',
    ] : [
      `Replaced: paired ToothFairy3 ${scan.case} labels ${scan.toothLabel} / ${scan.pulpLabel}, 0.3 mm.`,
      'Matched tooth and complete labelled pulp were smoothed without inventing or separating textbook canal counts. Hard-tissue boundaries, PDL and the chamber/canal display split are estimates.',
      'Uniformly fitted into the original atlas, not a single-patient mouth. Typical counts are not sample counts; unresolved branches and apical foramina were not invented.',
    ] : [chinese ? `未替换：${fdi} 仍为原站示意牙体/根管，不是 ToothFairy3 实测模型。` : `NOT REPLACED: ${fdi} retains the original schematic tooth/canals, not a measured ToothFairy3 model.`];
  }
  return chinese ? [
    `已替换牙位：${edition.completed.join('、')}。`,
    ...(edition.pending.length ? [`未替换牙位：${edition.pending.join('、')}，仍为原站示意模型。`] : [`全部牙位已替换，模型来自病例 ${edition.case}。`]),
    '替换牙采用同例配对牙体/牙髓，未虚构根管数量。组织分层和髓室/根管显示分区是估计；等比例适配原颌骨不代表同一患者，也不适合测量临床尺寸或根尖关系。',
    'ToothFairy3 派生模型按 CC BY-NC-SA 4.0 的非商业、署名和相同方式共享条件使用。仅供教学，未经专业逐牙审核。',
  ] : [
    `Replaced FDI teeth: ${edition.completed.join(', ')}.`,
    ...(edition.pending.length ? [`Not replaced: ${edition.pending.join(', ')}; original schematic models remain.`] : [`All tooth positions replaced, using cases ${edition.case}.`]),
    'Replacements use matched tooth/pulp labels without invented canal counts. Tissue boundaries and display partitions are estimates. Uniform fitting to the original jaws is not a single-patient registration or a basis for clinical measurements.',
    'ToothFairy3-derived models follow CC BY-NC-SA 4.0: noncommercial use, attribution and share-alike. Educational only; no professional per-tooth review.',
  ];
}
