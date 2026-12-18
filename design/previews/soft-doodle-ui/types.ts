import { APP_THEMES, type AppThemeId } from '../../../src/lib/appTheme'

export { APP_THEMES }
export type ThemeId = AppThemeId

export type StrokeMode = 'standard' | 'hand' | 'crayon'
export type PaperMode = 'clean' | 'grid' | 'grain'
export type IconMode = 'line' | 'sticker' | 'watercolor'
export type FeedbackMode = 'plain' | 'stamp' | 'illustration'
export type PlaygroundView = 'today' | 'weekly' | 'shop' | 'lab'

export interface StyleConfig {
  theme: ThemeId
  stroke: StrokeMode
  paper: PaperMode
  icon: IconMode
  feedback: FeedbackMode
  reducedMotion: boolean
}

export const STROKE_OPTIONS: ReadonlyArray<{ id: StrokeMode; label: string; hint: string }> = [
  { id: 'standard', label: '标准线条', hint: '1px 清晰轮廓，理性克制' },
  { id: 'hand', label: '自然手绘', hint: '固定种子双笔迹，转角轻微出头' },
  { id: 'crayon', label: '轻颗粒笔触', hint: '纸齿微颗粒滤镜，仅用于装饰描边' },
]

export const PAPER_OPTIONS: ReadonlyArray<{ id: PaperMode; label: string; hint: string }> = [
  { id: 'clean', label: '干净纸面', hint: '纯白表面，最高信息纯净度' },
  { id: 'grid', label: '浅方格纸', hint: '20px 低对比手账方格，不降正文对比' },
  { id: 'grain', label: '颗粒纸面', hint: '暖调棉纸底色叠加轻纤维纹理' },
]

export const ICON_OPTIONS: ReadonlyArray<{ id: IconMode; label: string; hint: string }> = [
  { id: 'line', label: '线性图标', hint: '统一 1.8px 圆润线帽' },
  { id: 'sticker', label: '粉彩贴纸', hint: '不规则模切粉彩背板 + 白边' },
  { id: 'watercolor', label: '手绘填色', hint: '轻微偏移水彩晕染 + 墨线排线' },
]

export const FEEDBACK_OPTIONS: ReadonlyArray<{ id: FeedbackMode; label: string; hint: string }> = [
  { id: 'plain', label: '普通完成', hint: '安静清晰的状态文字与对勾' },
  { id: 'stamp', label: '印章反馈', hint: '复古圆章/邮戳落印，温和有仪式感' },
  { id: 'illustration', label: '轻简插画', hint: '原创小芽徽章 + 非阻断暖心短句' },
]

export const VIEW_OPTIONS: ReadonlyArray<{ id: PlaygroundView; label: string; badge: string }> = [
  { id: 'today', label: '今日', badge: 'L1 温暖功能' },
  { id: 'weekly', label: '周报', badge: 'L2 手账叙事' },
  { id: 'shop', label: '收获', badge: 'L3 情感资产' },
  { id: 'lab', label: '风格实验室', badge: '四维对比与资产' },
]
