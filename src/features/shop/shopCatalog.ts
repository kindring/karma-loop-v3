import type { Bouquet } from '../../types/domain'

export type AssetKind = 'flower' | 'ribbon' | 'paper' | 'wrap'

export interface ShopAsset {
  id: string
  kind: AssetKind
  name: string
  cost: number
}

export const shopAssets: ShopAsset[] = [
  { id: 'flower-daisy', kind: 'flower', name: '小雏菊', cost: 0 },
  { id: 'flower-rose', kind: 'flower', name: '粉玫瑰', cost: 10 },
  { id: 'flower-tulip', kind: 'flower', name: '黄郁金香', cost: 12 },
  { id: 'ribbon-cotton', kind: 'ribbon', name: '棉绳', cost: 0 },
  { id: 'ribbon-linen', kind: 'ribbon', name: '亚麻丝带', cost: 5 },
  { id: 'ribbon-satin', kind: 'ribbon', name: '缎面丝带', cost: 8 },
  { id: 'paper-kraft', kind: 'paper', name: '牛皮纸', cost: 0 },
  { id: 'paper-white', kind: 'paper', name: '雾白纸', cost: 5 },
  { id: 'paper-pink', kind: 'paper', name: '浅粉珠光纸', cost: 8 },
  { id: 'wrap-simple', kind: 'wrap', name: '简单手捧', cost: 0 },
  { id: 'wrap-spiral', kind: 'wrap', name: '螺旋包', cost: 6 },
  { id: 'wrap-layered', kind: 'wrap', name: '层叠包', cost: 9 },
]

export const basicBouquet: Bouquet = {
  flowerIds: ['flower-daisy', 'flower-daisy', 'flower-daisy'],
  ribbonId: 'ribbon-cotton',
  paperId: 'paper-kraft',
  wrapId: 'wrap-simple',
}

export const findShopAsset = (id: string) =>
  shopAssets.find((asset) => asset.id === id)
