import type { AboutText } from './about-text.ts';
import { ZH_PARTS, ZH_STRUCTURES } from '../i18n/zh-anatomy.ts';

export const zhAbout: AboutText = {
  htmlLang: 'zh', title: '关于 Dental Scope：离线中英双语三维牙齿解剖图谱',
  description: '免费的开源三维牙齿解剖图谱：全部恒牙、牙位编号、牙体组织、颌骨、神经与肌肉。离线中英双语适配：段小段。',
  openExplorer: '打开三维探索 →', h1: 'Dental Scope：交互式三维牙齿解剖',
  lede: 'Dental Scope 是免费的开源三维牙齿解剖浏览器。旋转颅骨与上下颌，选择任一颗恒牙，逐层观察牙釉质、牙本质、牙髓和根管。本单文件版本可离线运行，无需安装或账号。',
  toc: ['功能', '全部 32 颗牙', '牙位编号', '牙齿类型', '解剖术语', '常见问题', '解剖来源'], onThisPage: '本页目录', featuresTitle: '可以做什么',
  features: [
    ['三维探索全口', '颅骨、上颌骨、下颌骨、牙龈和全部恒牙，包括第三磨牙（智齿）。'],
    ['观察每颗牙内部', '牙釉质、牙本质、牙骨质、牙周膜、髓室、髓角与根管。'],
    ['分解解剖结构', '逐层分离，也可将所有结构并排平铺。'], ['剖切', '切开模型，观察牙齿和骨的断面。'],
    ['三套编号', '随时切换 FDI（ISO 3950）、Universal（ADA）和 Palmer。'],
    ['神经、血管与肌肉', '下牙槽、舌及上牙槽神经、颞下颌关节和咀嚼肌。'], ['搜索', '按结构名称或牙位编号查找。'],
    ['中文与英文', '在探索器顶部切换，名称、说明、测验和导览同步改变。'],
  ],
  teethTitle: '全部 32 颗恒牙', teethIntro: '各链接打开三维探索器并选择相应牙齿。', quadrants: ['右上（FDI 第 1 象限）', '左上（FDI 第 2 象限）', '左下（FDI 第 3 象限）', '右下（FDI 第 4 象限）'],
  numberingTitle: '牙位编号系统', numberingIntro: '牙医用简短编号表示牙位。本工具同时显示三套常用系统，以下颌左侧第一磨牙为例：',
  numberingHead: ['系统', '规则', '下颌左侧第一磨牙'], numberingRows: [
    ['FDI（ISO 3950）', '两位数字：第一位为象限（1 右上、2 左上、3 左下、4 右下），第二位为从中线开始的位置（1 中切牙至 8 第三磨牙）。世界多数地区采用。', '36'],
    ['Universal（ADA）', '1 至 32，由右上第三磨牙沿上牙弓至左上，再由左下第三磨牙沿下牙弓至右下，主要用于美国。', '#19'],
    ['Palmer', '象限符号加 1–8 的位置数字。本工具用 UR、UL、LL、LR 加数字的文本形式表示，常用于英国及正畸。', 'LL6'],
  ],
  typesTitle: '牙齿类型', typesIntro: '恒牙每象限八颗：两颗切牙、一颗尖牙、两颗前磨牙和三颗磨牙。以下为典型教材描述，个体解剖存在差异。',
  upper: '上颌', lower: '下颌', functionLabel: '功能：', notesLabel: '注意：', rootsLabel: '牙根', canalsLabel: '根管', eruptionLabel: '萌出', viewIn3d: '三维查看：',
  glossaryTitle: '牙齿解剖术语', glossaryIntro: '可在三维模型中选择的结构及其简要说明。', glossaryGroups: ['牙体各部', '牙体组织', '牙周支持组织', '颌骨与关节', '神经与血管', '咀嚼肌与面肌'],
  termNames: { ...ZH_STRUCTURES, ...ZH_PARTS, 'pulp-horn': '髓角', 'apical-foramen': '根尖孔' },
  faqTitle: '常见问题', faq: [
    { q: 'Dental Scope 是什么？', a: '在浏览器内运行的免费开源人类牙齿三维解剖模型，可旋转颅骨和颌骨，选择任一恒牙，剥离牙釉质与牙本质观察牙髓、根管，也可观察周围神经、血管及肌肉。' },
    { q: '是否免费？', a: '免费使用，无需账号或安装。代码为 MIT 许可，BodyParts3D 衍生模型为 CC BY-SA 2.1 日本许可。本离线适配不依赖付费 API。' },
    { q: '适合谁使用？', a: '口腔医学生、口腔卫生与护理学生、希望在课堂展示三维模型的教师，以及对牙体结构和编号感兴趣的人。' },
    { q: '支持哪些编号？', a: '支持 FDI、Universal 和 Palmer。下颌左侧第一磨牙分别为 36、#19 和 LL6，可使用 FDI、UNI、PAL 按钮切换。' },
    { q: '能看牙齿内部吗？', a: '可以。选择牙齿后打开内部解剖，逐层分离牙釉质、牙本质、牙骨质、牙周膜、髓室和根管，或使用剖切工具观察断面。' },
    { q: '能在手机和平板使用吗？', a: '原站兼容支持 WebGL 的现代桌面和移动浏览器。此单文件版本主要验证 Windows 上的 Chrome 和 Edge；移动系统对本地 HTML 的打开方式可能有限制。' },
    { q: '有哪些语言？', a: '本离线版本提供中文和英文，包括解剖名称、说明、测验和导览。原项目的其他语言不在此版本的选择列表内。' },
    { q: '可以用于诊断吗？', a: '不可以。本工具仅为教学参考。牙内组织按简化比例建模，神经血管依据图谱适配，而非某个体的实测数据，不能用于诊断、治疗计划或临床决策。' },
  ],
  creditsTitle: '解剖来源与许可',
  creditsHtml: '原项目由 {author} 及贡献者制作，源码见 <a href="{repo}" rel="noopener">GitHub</a>。离线中英双语适配 / 署名：段小段。颌骨、牙齿、颅骨和肌肉来自 <a href="{bp3d}" rel="noopener">BodyParts3D</a>，© The Database Center for Life Science，采用 <a href="{licence}" rel="noopener">CC Attribution-Share Alike 2.1 Japan</a>。第三磨牙、牙龈、牙槽骨和关节为衍生模型，牙体内部组织按简化比例建模。部分神经血管路径依据 <a href="https://github.com/Z-Anatomy/Models-of-human-anatomy" rel="noopener">Z-Anatomy</a>（CC BY-SA 4.0）适配。上牙槽神经、下牙槽静脉、翼静脉丛及补充的 V1、VII、IX、X、XII、颅孔标记和关节运动为教学示意。上颌窦在上颌骨内推建，并非原始素材中的实测窦腔。文字采用 CC BY-SA 4.0。',
  note: '仅供教学参考，不用于诊断、治疗计划或临床决策。译文和原教学内容均待口腔专业审核。', footer: '免费三维牙齿解剖', madeBy: '原项目作者', otherLanguages: '语言',
};
