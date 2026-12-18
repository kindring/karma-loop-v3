import assert from 'node:assert/strict'
import { APP_THEMES, THEME_STORAGE_KEY, applyAppTheme, migrateLegacyTheme, resolveAppTheme } from './appTheme.ts'

assert.deepEqual(APP_THEMES.map((theme) => theme.name), ['经典绿', '雾蓝浮棠', '杏雾岩茶', '月藤青瓷', '霞梨松烟'])
assert.deepEqual(APP_THEMES[1].colors, ['#D6E6F2', '#88AEC9', '#4A6F91', '#F2C4C7'])
assert.equal(resolveAppTheme(null), 'classic-green')
assert.equal(resolveAppTheme('unknown'), 'classic-green')

const data = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: (key) => { data.delete(key) },
  },
})
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: { documentElement: { dataset: {} } },
})

assert.deepEqual(migrateLegacyTheme(undefined), { themeId: undefined, migrated: false })
data.set(THEME_STORAGE_KEY, 'sunset-pine')
assert.deepEqual(migrateLegacyTheme(undefined), { themeId: 'sunset-pine', migrated: true })
assert.equal(data.has(THEME_STORAGE_KEY), false)
data.set(THEME_STORAGE_KEY, 'sunset-pine')
assert.deepEqual(migrateLegacyTheme('mist-blue'), { themeId: 'mist-blue', migrated: false })
assert.equal(data.has(THEME_STORAGE_KEY), false)
data.set(THEME_STORAGE_KEY, 'bad-value')
assert.deepEqual(migrateLegacyTheme(undefined), { themeId: undefined, migrated: false })
applyAppTheme('classic-green')
assert.equal(document.documentElement.dataset.theme, 'classic-green')

console.log('appTheme: 10 assertions passed')
