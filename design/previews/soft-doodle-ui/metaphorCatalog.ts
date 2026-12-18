export type MetaphorId = 'book' | 'seed' | 'plant' | 'ticket' | 'stamp' | 'gift'

export interface MetaphorMeta {
  id: MetaphorId
  name: string
  assetName: string
  meaning: string
  pastelVar: string
  washPrimary: string
  washSecondary: string
  blobPath: string
}

export const METAPHOR_CATALOG: ReadonlyArray<MetaphorMeta> = [
  {
    id: 'book',
    name: '书本',
    assetName: 'sd-icon-book',
    meaning: '晨间阅读、学习笔记与静心输入',
    pastelVar: 'var(--sd-pastel-oat)',
    washPrimary: '#f1dec8',
    washSecondary: '#f6ca83',
    blobPath: 'M8 14c2-6 13-9 22-8 9 1 14 6 13 15-1 10-4 19-16 20-11 1-19-4-20-13-1-6 0-10 1-14Z',
  },
  {
    id: 'seed',
    name: '种子',
    assetName: 'sd-icon-seed',
    meaning: '习惯起点、小行动与日常萌芽',
    pastelVar: 'var(--sd-pastel-yellow)',
    washPrimary: '#f6ca83',
    washSecondary: '#dce8be',
    blobPath: 'M10 17c3-9 12-12 20-10 9 2 14 9 12 19-2 9-9 15-19 14-10-1-16-8-15-16 0-3 1-5 2-7Z',
  },
  {
    id: 'plant',
    name: '植物',
    assetName: 'sd-icon-plant',
    meaning: '持续浇灌、日积月累与生命秩序',
    pastelVar: 'var(--sd-pastel-green)',
    washPrimary: '#dce8be',
    washSecondary: '#f1dec8',
    blobPath: 'M11 12c5-6 16-7 23-2 7 5 9 15 6 23-3 8-12 11-21 9-9-2-14-10-13-19 1-4 2-8 5-11Z',
  },
  {
    id: 'ticket',
    name: '票据',
    assetName: 'sd-icon-ticket',
    meaning: '消费小票、时间票根与生活留痕',
    pastelVar: 'var(--sd-pastel-blue)',
    washPrimary: '#cde2f3',
    washSecondary: '#f6ca83',
    blobPath: 'M7 15c1-6 9-9 18-9 10 0 17 4 17 12 0 9-4 20-14 22-10 2-20-3-21-13-1-5-1-8 0-12Z',
  },
  {
    id: 'stamp',
    name: '印章',
    assetName: 'sd-icon-stamp',
    meaning: '打卡确认、周期达成与仪式感',
    pastelVar: 'var(--sd-pastel-purple)',
    washPrimary: '#ddd3ea',
    washSecondary: '#f5b8bf',
    blobPath: 'M9 13c4-7 14-8 22-6 8 2 13 9 12 18-1 10-7 17-17 17-10 0-18-5-19-15-1-5 0-10 2-14Z',
  },
  {
    id: 'gift',
    name: '礼物',
    assetName: 'sd-icon-gift',
    meaning: 'Karma 收获、心愿兑换与善待自己',
    pastelVar: 'var(--sd-pastel-pink)',
    washPrimary: '#f5b8bf',
    washSecondary: '#f6ca83',
    blobPath: 'M8 16c2-8 11-11 20-9 9 2 16 7 15 17-1 10-8 17-19 17-10 0-17-6-17-16 0-3 0-6 1-9Z',
  },
]
