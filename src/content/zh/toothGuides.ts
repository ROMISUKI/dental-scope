import type { ToothGuide } from '../toothGuides.ts';

export const ZH_GUIDE_LABELS = { nerves: '神经支配', pulp: '牙齿（牙髓）', facial: '唇颊侧牙龈', palatal: '腭侧牙龈', lingual: '舌侧牙龈', numbing: '麻醉', identify: '形态识别', type: '牙型', arch: '上下颌', side: '左右侧' };
const ASA = '上牙槽前神经。';
const ASA_PULP = '眶下神经（V2）分出的上牙槽前神经。';
const PREMOLAR_PULP = '上牙槽前神经，以及存在时参与支配的上牙槽中神经（许多人缺如该分支）。';
const NP = '鼻腭神经。';
const GP = '腭大神经。';
const GP_FORAMEN = '腭大神经，自腭大孔穿出，通常位于第二或第三磨牙腭侧。';
const PSA = '上牙槽后神经。';
const IAN = '下牙槽神经（V3），在牙根下方的下颌管内走行。';
const PREMOLAR_IAN = '下牙槽神经（V3）的切牙支，颏孔通常位于前磨牙根下方。';
const MENTAL = '颏神经。';
const LINGUAL = '舌神经。';
const BUCCAL = '颊神经（颊长神经）。';
const ANTERIOR_NUMBING = '通常在牙旁进行局部浸润麻醉；腭侧牙龈需单独鼻腭神经注射。';
const PREMOLAR_NUMBING = '通常进行局部浸润麻醉；腭侧牙龈需单独腭大神经注射。';
const MOLAR_NUMBING = '浸润麻醉或上牙槽后神经阻滞，腭侧牙龈需腭大神经注射。';
const LOWER_NUMBING = '下牙槽神经阻滞，或在颏孔处进行切牙神经阻滞。';
const LOWER_MOLAR_NUMBING = '下牙槽神经阻滞，并对颊侧牙龈单独进行颊神经注射。';
const UPPER_PREMOLAR = '上颌：牙冠直立于根上，两尖宽度接近；下颌前磨牙冠向舌侧倾斜，下颌第一前磨牙舌尖很小。';
const LOWER_INCISOR = '下颌：明显比上颌切牙窄，舌面平滑、舌隆突小；上颌切牙较宽，牙根较圆。';
const LOWER_MOLAR = '下颌：近远中两根并列，牙冠前后径大于颊舌径；上颌磨牙有三根，包括一根腭根。';

/** Seven source-equivalent rows: pulp, facial gum, oral gum, anaesthesia, type, arch, side clue. */
const rows: Record<string, [string, string, string, string, string, string, string]> = {
  'central-incisor:maxillary': [ASA_PULP, ASA, '鼻腭神经，从中切牙后方的切牙孔穿出。', ANTERIOR_NUMBING,
    '最宽的切牙：宽而铲形的牙冠，平直切缘，一个锥形根。', '上颌：远宽于下颌切牙，舌窝深、舌隆突明显；下颌切牙窄，牙根近远中向扁。', '近中切角几乎为直角，远中切角较圆。'],
  'lateral-incisor:maxillary': [ASA_PULP, ASA, NP, ANTERIOR_NUMBING,
    '类似缩小的中切牙：冠较窄、切角较圆，舌窝常有窝点，为单根。', '上颌：舌隆突、舌窝明显，根较圆；下颌切牙舌面平滑，根近远中向扁。', '远中切角明显较近中圆，根尖常向远中弯曲。'],
  'canine:maxillary': ['上牙槽前神经（由 V2 经眶下神经发出）。', ASA, '鼻腭神经，此处与腭大神经支配区重叠。', '通常局部浸润麻醉，腭侧牙龈需单独注射。',
    '一个长而尖的牙尖，通常具有全口最长的牙根。', '上颌：尖更锐、冠更宽，舌隆突和舌轴嵴明显；下颌尖牙较窄，舌面较平滑，近中轮廓几乎直线延至牙根。', '近中牙尖嵴短于远中牙尖嵴，远中接触区更靠近牙根。'],
  'first-premolar:maxillary': [PREMOLAR_PULP, '相同的上牙槽神经。', GP, PREMOLAR_NUMBING,
    '颊尖与腭尖两个牙尖，颊尖明显较大；最常为颊根和腭根两根。', UPPER_PREMOLAR, '近中牙颈部凹陷延至根面，近中边缘嵴有沟跨过，可据此定位近中。'],
  'second-premolar:maxillary': [PREMOLAR_PULP, '相同的上牙槽神经。', GP, PREMOLAR_NUMBING,
    '两尖高度接近，中央沟短、有较多小副沟，通常为单根。', '上颌：直立牙冠有大小接近的颊尖、腭尖；下颌第二前磨牙更方，常有两个舌尖。', '无深的近中凹陷，腭尖顶略偏近中，牙根常向远中弯曲。'],
  'first-molar:maxillary': ['上牙槽后神经始终参与支配；在存在上牙槽中神经的部分个体中，该神经也参与支配。', PSA, GP,
    '浸润麻醉或上牙槽后神经阻滞；少部分人需在牙近中补充注射，腭侧牙龈需腭大神经注射。',
    '最大的上颌牙冠，有四个主要牙尖，斜嵴从近中腭尖连到远中颊尖，腭侧常见卡氏尖，三根分散明显。',
    '上颌：两颊根与一长腭根共三根，牙冠呈菱形；下颌磨牙为近远中两根。', '使单个腭根朝向舌。大的近中腭尖（如有卡氏尖则位于此处）和宽的近中颊根指示近中，牙根向远中倾斜。'],
  'second-molar:maxillary': ['上牙槽后神经，在上颌结节附近进入骨后部。', PSA, GP_FORAMEN, MOLAR_NUMBING,
    '小于第一磨牙，远中腭尖小或缺如，常呈心形三尖轮廓；少见卡氏尖，三根更集中。', '上颌：两颊根、一腭根共三根；下颌磨牙为两根。', '将腭根转向舌，牙根向远中倾斜，牙冠近中半较大。'],
  'third-molar:maxillary': [PSA, PSA, GP_FORAMEN, MOLAR_NUMBING,
    '变异最大，通常为较小的心形三尖冠，牙根短且常融合。', '上颌：如根分离，通常为两颊根、一腭根；下颌第三磨牙前后径较长，通常仍有近远中根。', '融合根通常向远中弯曲。因变异大，常需结合排除法识别。'],
  'central-incisor:mandibular': ['切牙神经，是下牙槽神经（V3）在颏孔前方的延续；对侧纤维可跨越中线。', MENTAL, LINGUAL,
    '交叉纤维可使下牙槽神经阻滞后仍有部分感觉；局部浸润麻醉对下颌切牙也有效。',
    '最小的恒牙，牙冠窄且近乎对称，切角锐、切缘平直，单根近远中向扁。', LOWER_INCISOR, '两切角均锐利，左右很难区分，远中根面稍深的纵沟是较有用的线索。'],
  'lateral-incisor:mandibular': ['切牙神经（下牙槽神经，V3），有部分来自对侧的交叉纤维。', MENTAL, LINGUAL,
    '下牙槽神经阻滞或颏孔处切牙神经阻滞，也可用局部浸润麻醉。',
    '略大于下颌中切牙，远中切角更圆，单根扁平。', LOWER_INCISOR, '切缘顺应牙弓向远中舌侧扭转，舌隆突偏远中，远中切角较圆。'],
  'canine:mandibular': ['切牙神经（下牙槽神经，V3）。', MENTAL, LINGUAL,
    '下牙槽神经阻滞，或颏孔处切牙神经阻滞，后者也作用于同侧前磨牙和切牙。',
    '一个尖锐牙尖和一个较长牙根。', '下颌：冠较窄、舌面平滑，牙尖较钝，近中轮廓近乎直线延续至根；上颌尖牙较宽，舌隆突和舌轴嵴明显。', '近中牙尖嵴较短，近中冠根轮廓几乎呈直线，远中接触区更靠近牙根。'],
  'first-premolar:mandibular': [PREMOLAR_IAN, MENTAL, LINGUAL, LOWER_NUMBING,
    '类似小尖牙，有大的尖锐颊尖和很小、不承担主要咀嚼的舌尖，为单根。', '下颌：冠在根上向舌侧倾斜，舌尖很小；上颌前磨牙冠直立，两尖宽度接近。', '近中舌沟隔开近中边缘嵴和舌尖，近中边缘嵴低于远中。'],
  'second-premolar:mandibular': [PREMOLAR_IAN, MENTAL, LINGUAL, LOWER_NUMBING,
    '牙冠较方，舌侧比第一前磨牙发育好；可为三尖（一个颊尖、两个舌尖，Y 形沟）或双尖（H / U 形沟），为单根。',
    '下颌：单根上的冠向舌侧倾斜；上颌第二前磨牙冠直立，两尖均衡。', '三尖型近中舌尖大于远中舌尖；双尖型舌尖顶偏近中。'],
  'first-molar:mandibular': [IAN, BUCCAL, LINGUAL,
    '下牙槽神经阻滞通常也影响舌神经；颊侧牙龈需单独颊神经注射。颊神经也可能经磨牙后小孔到达磨牙，是麻醉不全的原因之一。',
    '五尖：颊侧三个（近中颊尖、远中颊尖和小远中尖），舌侧两个；近远中两根分离明显。', LOWER_MOLAR, '小远中尖标示远中端，舌尖较高较锐，近中根向远中弯曲，较直的远中根向远中倾斜。'],
  'second-molar:mandibular': [IAN, BUCCAL, LINGUAL, LOWER_MOLAR_NUMBING,
    '四尖大小接近，沟呈十字形，两根较第一磨牙更接近、更平行。', LOWER_MOLAR, '牙根向远中倾斜，近中颊尖最大。'],
  'third-molar:mandibular': ['下牙槽神经（V3），牙根常靠近下颌管。', BUCCAL, '舌神经，可紧邻该牙旁薄的舌侧骨板。', LOWER_MOLAR_NUMBING,
    '变异较大，常为较小、咬合面皱褶较多的四或五尖冠，根短且常融合。', '下颌：冠的前后径较长，有近中根和远中根；上颌第三磨牙常为心形三尖。', '常融合的牙根向远中弯曲。'],
};

export function chineseToothGuide(key: string): ToothGuide | undefined {
  const values = rows[key.replace(/^tooth:/, '')];
  if (!values) return undefined;
  const lower = key.endsWith(':mandibular');
  const lip = key.includes('incisor') || key.includes(':canine:');
  const sideRule = `将牙冠朝${lower ? '上' : '下'}，${lip ? '唇面' : '颊面'}朝向自己：近中位于你的右侧则来自口腔右侧，位于你的左侧则来自口腔左侧。`;
  const L = ZH_GUIDE_LABELS;
  return [
    { title: L.nerves, rows: [L.pulp, L.facial, lower ? L.lingual : L.palatal, L.numbing].map((label, i) => ({ label, value: values[i] })) },
    { title: L.identify, rows: [L.type, L.arch, L.side].map((label, i) => ({ label, value: `${values[i + 4]}${i === 2 ? ` ${sideRule}` : ''}` })) },
  ];
}
