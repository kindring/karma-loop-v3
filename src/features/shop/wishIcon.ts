export type WishIconKind = 'drink' | 'film' | 'book' | 'travel' | 'gift'

export const WISH_KIND_TO_SEMANTIC_ID: Record<WishIconKind, `life.${string}`> = {
  drink: 'life.tea_cup',
  film: 'life.camera_film',
  book: 'life.book_open',
  travel: 'life.bicycle',
  gift: 'life.gift_parcel',
}

export function wishIconForName(name: string): WishIconKind {
  if (/奶茶|茶饮|果茶|咖啡|饮料|喝.{0,3}茶/.test(name)) return 'drink'
  if (/电影|影院|观影|看.{0,3}片/.test(name)) return 'film'
  if (/读书|阅读|小说|绘本|书/.test(name)) return 'book'
  if (/旅行|旅游|出游|远足|露营|度假/.test(name)) return 'travel'
  return 'gift'
}

export function inferredWishSemanticId(name: string): `life.${string}` {
  return WISH_KIND_TO_SEMANTIC_ID[wishIconForName(name)]
}
