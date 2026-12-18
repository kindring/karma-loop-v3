import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wishIconForName } from './wishIcon.ts'

test('wish artwork follows its current name and falls back to gift', () => {
  assert.equal(wishIconForName('喝一杯奶茶'), 'drink')
  assert.equal(wishIconForName('周末看电影'), 'film')
  assert.equal(wishIconForName('买一本想读的书'), 'book')
  assert.equal(wishIconForName('去海边旅行'), 'travel')
  assert.equal(wishIconForName('给自己一个惊喜'), 'gift')
  assert.equal(wishIconForName('奶茶改成一本书'), 'drink')
})
