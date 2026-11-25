/** Standard Chinese anatomical names, keyed to the original registry (no geometry changes). */
export const ZH_TYPES = {
  'central-incisor': '中切牙', 'lateral-incisor': '侧切牙', canine: '尖牙',
  'first-premolar': '第一前磨牙', 'second-premolar': '第二前磨牙',
  'first-molar': '第一磨牙', 'second-molar': '第二磨牙', 'third-molar': '第三磨牙',
};
export const ZH_PARTS = {
  crown: '牙冠', root: '牙根', roots: '牙根', enamel: '牙釉质', dentin: '牙本质',
  'dentin-coronal': '冠部牙本质', 'dentin-radicular': '根部牙本质', cementum: '牙骨质',
  pulp: '牙髓', 'pulp-chamber': '髓室', pdl: '牙周膜', 'root-canal': '根管', 'root-canals': '根管', cej: '釉牙骨质界', apex: '根尖',
};
export const ZH_ROOTS: Record<string, string> = { mesial: '近中', distal: '远中', buccal: '颊侧', palatal: '腭侧', lingual: '舌侧', mesiobuccal: '近中颊侧', distobuccal: '远中颊侧' };
export const ZH_STRUCTURES: Record<string, string> = {
  'dental-anatomy': '牙齿解剖', maxilla: '上颌骨', 'maxillary-alveolar-process': '上颌牙槽突', 'maxillary-sinus': '上颌窦',
  'maxillary-dentition': '上颌牙弓', 'upper-right-quadrant': '右上象限', 'upper-left-quadrant': '左上象限', 'lower-left-quadrant': '左下象限', 'lower-right-quadrant': '右下象限',
  mandible: '下颌骨', 'mandible-body': '下颌体与下颌支', 'mandibular-alveolar-process': '下颌牙槽部', 'mandibular-dentition': '下颌牙弓',
  periodontium: '牙周组织', gingiva: '牙龈', 'gingiva-upper': '上颌牙龈', 'gingiva-lower': '下颌牙龈',
  neurovascular: '神经与血管', nerves: '神经', 'mandibular-nerve-branches': '下颌神经（V3）分支', 'maxillary-nerve-branches': '上颌神经（V2）分支',
  vessels: '血管', 'arterial-supply': '动脉供血', 'venous-drainage': '静脉回流', tmj: '颞下颌关节', skull: '颅骨（参照）',
  'frontal-bone': '额骨', 'occipital-bone': '枕骨', 'sphenoid-bone': '蝶骨', 'ethmoid-bone': '筛骨', vomer: '犁骨', 'hyoid-bone': '舌骨',
  muscles: '咀嚼肌与口周肌', 'orbicularis-oris': '口轮匝肌', 'mandibular-condyle': '下颌髁突头', 'mandibular-foramen': '下颌孔', 'mental-foramen': '颏孔',
  'inferior-alveolar-nerve': '下牙槽神经', 'mental-nerve': '颏神经', 'incisive-nerve': '切牙神经', 'lingual-nerve': '舌神经', 'infraorbital-nerve': '眶下神经',
  'posterior-superior-alveolar-nerve': '上牙槽后神经', 'middle-superior-alveolar-nerve': '上牙槽中神经', 'anterior-superior-alveolar-nerve': '上牙槽前神经',
  'greater-palatine-nerve': '腭大神经', 'nasopalatine-nerve': '鼻腭神经', 'inferior-alveolar-artery': '下牙槽动脉', 'inferior-alveolar-vein': '下牙槽静脉',
  'trigeminal-nerve': '三叉神经（V）', 'mandibular-nerve': '下颌神经（V3）', 'maxillary-nerve': '上颌神经（V2）', 'buccal-nerve': '颊神经',
  'external-carotid-artery': '颈外动脉', 'maxillary-artery': '上颌动脉', 'posterior-superior-alveolar-artery': '上牙槽后动脉', 'descending-palatine-artery': '腭降动脉',
  'buccal-artery': '颊动脉', 'facial-artery': '面动脉', 'pterygoid-plexus': '翼静脉丛', 'maxillary-vein': '上颌静脉', 'retromandibular-vein': '下颌后静脉', 'facial-vein': '面静脉', 'internal-jugular-vein': '颈内静脉',
  'articular-disc': '关节盘', 'articular-fossa': '下颌关节窝', 'temporal-bone': '颞骨', 'zygomatic-bone': '颧骨', 'palatine-bone': '腭骨', 'parietal-bone': '顶骨', 'nasal-bone': '鼻骨', 'lacrimal-bone': '泪骨', 'inferior-nasal-concha': '下鼻甲',
  masseter: '咬肌', 'masseter-superficial': '咬肌浅部', 'masseter-deep': '咬肌深部', 'lateral-pterygoid': '翼外肌', 'lateral-pterygoid-upper': '翼外肌上头', 'lateral-pterygoid-lower': '翼外肌下头', temporalis: '颞肌', 'medial-pterygoid': '翼内肌', buccinator: '颊肌', mentalis: '颏肌',
  'trigeminal-nerves': '三叉神经（V）', 'facial-nerves': '面神经（VII）', 'lower-cranial-nerves': '脑神经 IX、X、XII',
  'infraorbital-foramen': '眶下孔', 'ophthalmic-nerve': '眼神经（V1）', 'facial-nerve': '面神经（VII）', 'glossopharyngeal-nerve': '舌咽神经（IX）', 'vagus-nerve': '迷走神经（X）', 'hypoglossal-nerve': '舌下神经（XII）',
  'facial-temporal-branch': '面神经颞支', 'facial-zygomatic-branch': '面神经颧支', 'facial-buccal-branch': '面神经颊支', 'facial-marginal-mandibular-branch': '面神经下颌缘支', 'facial-cervical-branch': '面神经颈支',
  'mandibular-canal': '下颌管', 'superior-orbital-fissure': '眶上裂', 'foramen-rotundum': '圆孔', 'foramen-ovale': '卵圆孔', 'stylomastoid-foramen': '茎乳孔', 'jugular-foramen': '颈静脉孔', 'hypoglossal-canal': '舌下神经管', 'articular-eminence': '关节结节',
  'paranasal-sinuses': '鼻旁窦', 'frontal-sinus': '额窦', 'sphenoidal-sinus': '蝶窦',
};
export const ZH_SURFACES: Record<string, string> = {
  'buccal-cusp': '颊尖', 'lingual-cusp': '舌尖 / 腭尖', 'mesiobuccal-cusp': '近中颊尖', 'distobuccal-cusp': '远中颊尖',
  'mesiolingual-cusp': '近中舌尖 / 近中腭尖', 'distolingual-cusp': '远中舌尖 / 远中腭尖', 'distal-cusp': '远中尖',
  'cusp-tip': '牙尖顶', 'incisal-edge': '切缘', cingulum: '舌隆突', 'lingual-ridge': '舌轴嵴', 'lingual-fossa': '舌窝', 'mesiolingual-fossa': '近中舌窝', 'distolingual-fossa': '远中舌窝',
  'central-fossa': '中央窝', 'mesial-fossa': '近中窝', 'distal-fossa': '远中窝', 'mesial-marginal-ridge': '近中边缘嵴', 'distal-marginal-ridge': '远中边缘嵴', 'oblique-ridge': '斜嵴', 'transverse-ridge': '横嵴',
  'central-groove': '中央沟', 'buccal-groove': '颊沟', 'lingual-groove': '舌沟 / 腭沟', 'distal-oblique-groove': '远中斜沟', 'distobuccal-groove': '远中颊沟', 'mesiolingual-groove': '近中舌沟',
  'labial-ridge': '唇轴嵴', 'buccal-ridge': '颊轴嵴', 'buccal-triangular-ridge': '颊尖三角嵴', 'lingual-triangular-ridge': '舌尖 / 腭尖三角嵴', 'mesial-marginal-groove': '近中边缘沟',
};
