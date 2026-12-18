export type ArtDirectionId = 'A' | 'B' | 'C'

export interface ArtDirectionMeta {
  id: ArtDirectionId
  code: string
  name: string
  tagline: string
  summary: string
  traits: ReadonlyArray<string>
}

export const ART_DIRECTIONS: ReadonlyArray<ArtDirectionMeta> = [
  {
    id: 'A',
    code: '方案 A',
    name: '清新手账',
    tagline: '干净白底 · 明快模切贴纸 · 轻和纸胶带点缀',
    summary: '把界面留白给呼吸感，用亮丽干净的模切小贴纸与少量胶带/细笔框营造轻松明快的手账秩序。',
    traits: ['纯白高亮功能卡', '白边模切生活贴纸', '和纸胶带与星芒点缀', '糖果淡彩印章贴'],
  },
  {
    id: 'B',
    code: '方案 B',
    name: '自然生活',
    tagline: '阳光植物物件 · 柔和不透明水彩 · 开放枝叶边框',
    summary: '去掉生硬封闭方框，用晨光、书本、玻璃水杯与窗台植物水彩物件，呈现舒展温暖的自然生活感。',
    traits: ['晨光窗台生活场景', '轻晕染植物水彩物件', '枝叶角饰替代整框', '植物花环墨印'],
  },
  {
    id: 'C',
    code: '方案 C',
    name: '彩铅绘本',
    tagline: '彩铅排线颗粒 · 暖色蜡笔边框 · 简洁功能清单',
    summary: '功能列表保持极简清爽，把彩铅排线与干画法蜡笔纸齿集中在原创物件与顶部情感画框里。',
    traits: ['斜向彩铅排线填色', '双层干蜡笔手绘边框', '绘本感生活物件', '彩铅星芒圆章'],
  },
]

export type V2ObjectId = 'reading' | 'water' | 'walk' | 'sleep' | 'noodle' | 'rosemary'

export type PencilStrokeVariant = 'C1' | 'C2' | 'C3'
export type PencilAssetId = 'reading' | 'water' | 'walk' | 'sleep' | 'plant' | 'sun'

export interface PencilVariantMeta {
  id: PencilStrokeVariant
  code: string
  name: string
  summary: string
}

export const PENCIL_VARIANTS: ReadonlyArray<PencilVariantMeta> = [
  {
    id: 'C1',
    code: 'C1',
    name: '现有彩铅描边',
    summary: '统一深炭灰 #463930、约 2.1px 闭合外轮廓 + 颗粒滤镜（作为对照基线）',
  },
  {
    id: 'C2',
    code: 'C2',
    name: '柔边同色系彩铅',
    summary: '按物体色相选用暖棕/陶红/灰蓝/森绿深彩铅描边（1.35–1.5px），内部线更细浅，非关键边轻断开并保留轻微溢色',
  },
  {
    id: 'C3',
    code: 'C3',
    name: '弱描边 / 无描边彩绘',
    summary: '以彩铅层次填色与深一阶阴影塑形，去除外围闭合框线，仅留极细结构笔触维持小尺寸辨识度',
  },
]

export const PENCIL_ASSETS: ReadonlyArray<{ id: PencilAssetId; name: string; metaphor: string }> = [
  { id: 'reading', name: '书本', metaphor: '晨读与热茶' },
  { id: 'water', name: '水杯', metaphor: '柠檬薄荷水杯' },
  { id: 'walk', name: '鞋子', metaphor: '晴天帆布鞋' },
  { id: 'sleep', name: '台灯', metaphor: '暖灯与弯月' },
  { id: 'plant', name: '植物', metaphor: '窗台迷迭香盆栽' },
  { id: 'sun', name: '太阳', metaphor: '晨光与微云' },
]
