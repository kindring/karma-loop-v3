import assert from 'node:assert/strict'
import {
  habitIconOptions,
  isLegacyFlowerIcon,
  normalizeStoredHabitIconId,
  resolveHabitIconId,
} from './habitIconCatalog'
import { HabitLibraryIcon } from './HabitLibraryIcon'
import { useArtPackStore } from '../../stores/useArtPackStore'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

assert.equal(habitIconOptions.length, 8)
assert.equal(new Set(habitIconOptions.map((option) => option.id)).size, 8)
assert.equal(resolveHabitIconId('moon-blue'), 'moon-blue')
assert.equal(resolveHabitIconId(undefined), 'flower-pink')
assert.equal(resolveHabitIconId('unknown'), 'flower-pink')
assert.deepEqual(habitIconOptions.map((option) => option.id), [
  'flower-pink', 'bear-yellow', 'flower-blue', 'flower-purple', 'flower-orange',
  'star-gold', 'moon-blue', 'bunny-lilac',
])
assert.equal(resolveHabitIconId('flower-yellow'), 'bear-yellow')
assert.equal(resolveHabitIconId('bear-yellow'), 'bear-yellow')
assert.equal(normalizeStoredHabitIconId('life.book_open'), 'life.book_open')
assert.equal(normalizeStoredHabitIconId('decor.bear_yellow'), 'bear-yellow')
assert.equal(isLegacyFlowerIcon('flower-pink'), true)
assert.equal(isLegacyFlowerIcon('life.book_open'), false)
assert.equal(
  renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'flower-yellow' })),
  renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'bear-yellow' })),
)
assert.notEqual(
  renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'flower-yellow' })),
  renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'flower-pink' })),
)

// When packs are not yet loaded, life.* falls back cleanly to SVG icon without crashing
const fallbackMarkup = renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'life.book_open' }))
assert.ok(fallbackMarkup.includes('<svg'))

// When formal packs are loaded, life.* renders active pack WebP and reacts to pack switching
useArtPackStore.getState().setPacksForTest(
  {
    'c2-minimal-doodle': {
      schemaVersion: 1,
      packId: 'c2-minimal-doodle',
      name: '绒边蜡笔手账',
      version: '1.1.0',
      author: 'Karma Loop',
      style: 'minimal',
      description: 'test',
      isDefault: false,
      assets: {
        'life.book_open': { kind: 'static', format: 'webp', placeholder: false, src: 'assets/life-book-open.webp' },
      },
    },
    'c2-soft-pencil': {
      schemaVersion: 1,
      packId: 'c2-soft-pencil',
      name: '彩铅绘本精绘',
      version: '0.5.0',
      author: 'Karma Loop',
      style: 'pencil',
      description: 'test',
      isDefault: true,
      assets: {
        'life.book_open': { kind: 'static', format: 'webp', placeholder: false, src: 'assets/life-book-open.webp' },
      },
    },
  },
  'c2-minimal-doodle',
)
const chunkyMarkup = renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'life.book_open' }))
assert.ok(chunkyMarkup.includes('/art-packs/c2-minimal-doodle/assets/life-book-open.webp'))
useArtPackStore.getState().setActivePackId('c2-soft-pencil')
const pencilMarkup = renderToStaticMarkup(createElement(HabitLibraryIcon, { iconId: 'life.book_open' }))
assert.ok(pencilMarkup.includes('/art-packs/c2-soft-pencil/assets/life-book-open.webp'))

console.log('HabitLibraryIcon: 17 assertions passed')
