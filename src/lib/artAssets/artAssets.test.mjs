import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  SEMANTIC_ASSET_REGISTRY,
  isValidPackRelativePath,
  resolveArtAsset,
  resolveGrowthStage,
  validateArtPackManifest,
} from './core.ts'
import {
  LEGACY_HABIT_ICON_TO_SEMANTIC_ID,
  LIFE_SEMANTIC_CATALOG,
  LIFE_SEMANTIC_CATEGORIES,
  auditLifeCatalogCoverage,
  getLifeAssetDeliveryStatus,
  normalizeHabitIconSemanticId,
  recommendLifeAssetsByHabitName,
  searchLifeAssets,
} from './lifeCatalog.ts'

const PACKS_ROOT = resolve(process.cwd(), 'public', 'art-packs')

function readPack(packId) {
  const manifestPath = join(PACKS_ROOT, packId, 'manifest.json')
  return JSON.parse(readFileSync(manifestPath, 'utf8'))
}

test('AA-004: independent growth stage mapping handles all 6 stages and invalid counts safely', () => {
  assert.equal(resolveGrowthStage(0).stage, 1)
  assert.equal(resolveGrowthStage(1).stage, 2)
  assert.equal(resolveGrowthStage(2).stage, 2)
  assert.equal(resolveGrowthStage(3).stage, 3)
  assert.equal(resolveGrowthStage(5).stage, 3)
  assert.equal(resolveGrowthStage(6).stage, 4)
  assert.equal(resolveGrowthStage(11).stage, 4)
  assert.equal(resolveGrowthStage(12).stage, 5)
  assert.equal(resolveGrowthStage(20).stage, 5)
  assert.equal(resolveGrowthStage(21).stage, 6)
  assert.equal(resolveGrowthStage(99).stage, 6)

  // Safety boundaries
  assert.equal(resolveGrowthStage(-10).stage, 1)
  assert.equal(resolveGrowthStage(Number.NaN).stage, 1)
  assert.equal(resolveGrowthStage(5.9).stage, 3)
  assert.equal(resolveGrowthStage(21).nextMin, null)
  assert.equal(resolveGrowthStage(21).progressToNext, 100)
})

test('AA-003: relative path validation allows SVG/PNG/WebP and rejects traversal or external URLs', () => {
  assert.equal(isValidPackRelativePath('assets/habit-reading-s1.svg'), true)
  assert.equal(isValidPackRelativePath('assets/hydration-s6.png'), true)
  assert.equal(isValidPackRelativePath('assets/growth-s4.webp'), true)
  assert.equal(isValidPackRelativePath('../secret.svg'), false)
  assert.equal(isValidPackRelativePath('/absolute/path.svg'), false)
  assert.equal(isValidPackRelativePath('https://example.com/a.png'), false)
  assert.equal(isValidPackRelativePath('assets/script.js'), false)
})

test('AA-005: 3-tier resolution covers active hit, missing-asset fallback, missing-stage fallback, and functional icon fallback', () => {
  const defaultPack = readPack('c2-soft-pencil')
  const inkPack = readPack('ink-sketch-minimal')

  // Direct hit on active pack
  const direct = resolveArtAsset({
    semanticId: 'growth.generic',
    recordCount: 12,
    activePack: inkPack,
    defaultPack,
  })
  assert.equal(direct.stage, 5)
  assert.equal(direct.resolvedPackId, 'ink-sketch-minimal')
  assert.equal(direct.fallbackReason, 'none')
  assert.equal(direct.src, '/art-packs/ink-sketch-minimal/assets/growth-generic-s5.svg')

  // Tier 1 fallback: missing asset in active pack -> default pack
  const missingAsset = resolveArtAsset({
    semanticId: 'habit.reading',
    recordCount: 6,
    activePack: inkPack,
    defaultPack,
  })
  assert.equal(missingAsset.stage, 4)
  assert.equal(missingAsset.resolvedPackId, 'c2-soft-pencil')
  assert.equal(missingAsset.fallbackReason, 'pack-missing-asset')
  assert.equal(missingAsset.src, '/art-packs/c2-soft-pencil/assets/habit-reading-s4.svg')

  // Tier 2 fallback: missing stage 4 in inkPack -> default pack stage 4
  const missingStage = resolveArtAsset({
    semanticId: 'habit.hydration',
    recordCount: 6,
    activePack: inkPack,
    defaultPack,
  })
  assert.equal(missingStage.stage, 4)
  assert.equal(missingStage.resolvedPackId, 'c2-soft-pencil')
  assert.equal(missingStage.fallbackReason, 'pack-missing-stage')
  assert.equal(missingStage.src, '/art-packs/c2-soft-pencil/assets/habit-hydration-s4.svg')

  // Tier 3 fallback: no default pack + missing asset -> functional icon
  const iconFallback = resolveArtAsset({
    semanticId: 'habit.reading',
    recordCount: 3,
    activePack: inkPack,
    defaultPack: null,
  })
  assert.equal(iconFallback.src, null)
  assert.equal(iconFallback.resolvedPackId, null)
  assert.equal(iconFallback.fallbackReason, 'default-missing-fallback-icon')
  assert.equal(iconFallback.fallbackIconId, 'flower-pink')
})

test('AA-006: disk manifests validate accurately and all default pack files exist on disk', () => {
  const c2 = readPack('c2-soft-pencil')
  const c2Report = validateArtPackManifest(c2)
  assert.equal(c2Report.valid, true)
  assert.equal(c2Report.coveredAssets, SEMANTIC_ASSET_REGISTRY.length)
  assert.equal(c2Report.missingAssets.length, 0)
  assert.equal(c2Report.missingStages.length, 0)
  assert.equal(c2Report.invalidPaths.length, 0)
  assert.equal(c2Report.placeholderAssets.length, SEMANTIC_ASSET_REGISTRY.length)

  // Verify every referenced file in c2-soft-pencil exists on disk
  for (const entry of Object.values(c2.assets)) {
    if (entry.kind === 'static') {
      assert.equal(existsSync(join(PACKS_ROOT, 'c2-soft-pencil', entry.src)), true, `Missing ${entry.src}`)
    } else if (entry.kind === 'progressive') {
      for (const stagePath of Object.values(entry.stages)) {
        assert.equal(existsSync(join(PACKS_ROOT, 'c2-soft-pencil', stagePath)), true, `Missing ${stagePath}`)
      }
    }
  }

  // Ink pack intentionally omits some assets & hydration stages 4/5
  const ink = readPack('ink-sketch-minimal')
  const inkReport = validateArtPackManifest(ink)
  assert.equal(inkReport.valid, false)
  assert.ok(inkReport.missingAssets.includes('habit.reading'))
  const hydrationMissing = inkReport.missingStages.find((m) => m.semanticId === 'habit.hydration')
  assert.deepEqual(hydrationMissing?.stages, [4, 5])
})

test('AA2-002: 12 life semantic categories and 74 selectable semantics (24 P0 + 42 P1 + 8 decor) are complete and unique', () => {
  assert.equal(LIFE_SEMANTIC_CATEGORIES.length, 12)
  assert.equal(LIFE_SEMANTIC_CATALOG.length, 74)

  const uniqueIds = new Set(LIFE_SEMANTIC_CATALOG.map((item) => item.id))
  assert.equal(uniqueIds.size, LIFE_SEMANTIC_CATALOG.length)

  const categoryIds = new Set(LIFE_SEMANTIC_CATEGORIES.map((c) => c.id))
  const p0Items = LIFE_SEMANTIC_CATALOG.filter((item) => item.priority === 'p0')
  const p1Items = LIFE_SEMANTIC_CATALOG.filter((item) => item.priority === 'p1')
  const builtinItems = LIFE_SEMANTIC_CATALOG.filter((item) => item.priority === 'builtin')

  assert.equal(p0Items.length, 24)
  assert.equal(p1Items.length, 42)
  assert.equal(builtinItems.length, 8)

  for (const item of LIFE_SEMANTIC_CATALOG) {
    assert.ok(categoryIds.has(item.lifeCategory), `Unknown category on ${item.id}`)
    assert.ok(item.label.trim().length > 0, `Empty label on ${item.id}`)
    assert.ok(item.keywords.length > 0, `Empty keywords on ${item.id}`)
  }

  for (const item of p0Items) {
    assert.ok(item.promptSubject && item.promptSubject.trim().length > 0, `Missing promptSubject on P0 ${item.id}`)
  }
})

test('AA2-003: prompts.json covers all 24 P0 items and coverage audit honestly separates official, placeholder, and missing', () => {
  const c2 = readPack('c2-soft-pencil')
  const report = auditLifeCatalogCoverage(c2)

  assert.equal(report.totalSelectable, 74)
  assert.equal(report.officialCount, 52) // 24 P0 + 20 P1 official WebPs + 8 built-in decor icons
  assert.equal(report.placeholderCount, 0) // Zero static life placeholders left!
  assert.equal(report.missingCount, 22) // Remaining P1 items only
  assert.equal(report.p0Total, 24)
  assert.equal(report.p0Official, 24) // 100% P0 delivered!
  assert.equal(report.p0Placeholder, 0)
  assert.equal(report.p0Missing, 0)
  assert.equal(report.productionGaps.length, 22)

  // Verify status classification individually
  const book = LIFE_SEMANTIC_CATALOG.find((x) => x.id === 'life.book_open')
  const gift = LIFE_SEMANTIC_CATALOG.find((x) => x.id === 'life.gift_parcel')
  const receipt = LIFE_SEMANTIC_CATALOG.find((x) => x.id === 'life.receipt_book')
  const vinyl = LIFE_SEMANTIC_CATALOG.find((x) => x.id === 'life.vinyl_record')
  const pinkFlower = LIFE_SEMANTIC_CATALOG.find((x) => x.id === 'decor.flower_pink')
  assert.equal(getLifeAssetDeliveryStatus(book, c2), 'official')
  assert.equal(getLifeAssetDeliveryStatus(gift, c2), 'official')
  assert.equal(getLifeAssetDeliveryStatus(receipt, c2), 'official')
  assert.equal(getLifeAssetDeliveryStatus(vinyl, c2), 'missing')
  assert.equal(getLifeAssetDeliveryStatus(pinkFlower, c2), 'official')

  // Verify prompts.json on disk covers all 24 P0 semantics and all official-done files exist
  const sourceRoot = resolve(process.cwd(), 'art-source', 'c2-soft-pencil')
  const promptsPath = join(sourceRoot, 'prompts.json')
  const promptsDoc = JSON.parse(readFileSync(promptsPath, 'utf8'))
  assert.equal(promptsDoc.packId, 'c2-soft-pencil')
  assert.equal(promptsDoc.p0Batch.length, 24)
  const promptIds = new Set(promptsDoc.p0Batch.map((x) => x.semanticId))
  for (const p0 of LIFE_SEMANTIC_CATALOG.filter((item) => item.priority === 'p0')) {
    assert.ok(promptIds.has(p0.id), `prompts.json missing P0 ${p0.id}`)
  }

  const allEntries = [...promptsDoc.p0Batch, ...(promptsDoc.p1Delivered ?? [])]
  const delivered = allEntries.filter((x) => x.status === 'official-done')
  assert.equal(delivered.length, 44)
  for (const item of delivered) {
    assert.equal(existsSync(join(sourceRoot, item.rawFile)), true, `Missing raw PNG ${item.rawFile}`)
    assert.equal(
      existsSync(join(PACKS_ROOT, 'c2-soft-pencil', item.runtimeFile)),
      true,
      `Missing runtime WebP ${item.runtimeFile}`,
    )
  }

  // Verify default primary pack c2-minimal-doodle (绒边蜡笔手账) also reaches 44/44 parity with zero placeholders
  const chunky = readPack('c2-minimal-doodle')
  const chunkyReport = auditLifeCatalogCoverage(chunky)
  assert.equal(chunkyReport.officialCount, 52)
  assert.equal(chunkyReport.placeholderCount, 0)
  assert.equal(chunkyReport.p0Official, 24)
  for (const entry of Object.values(chunky.assets)) {
    if (entry.kind === 'static') {
      assert.equal(existsSync(join(PACKS_ROOT, 'c2-minimal-doodle', entry.src)), true, `Missing chunky ${entry.src}`)
    }
  }
})

test('AA2-004: local habit name keyword recommendations and category/keyword search work offline', () => {
  assert.deepEqual(recommendLifeAssetsByHabitName('   '), [])

  const readRecs = recommendLifeAssetsByHabitName('晨间阅读 20 分钟')
  assert.equal(readRecs[0]?.id, 'life.book_open')

  const waterRecs = recommendLifeAssetsByHabitName('喝够温水')
  assert.equal(waterRecs[0]?.id, 'life.water_glass')

  const runRecs = recommendLifeAssetsByHabitName('傍晚跑步')
  assert.equal(runRecs[0]?.id, 'life.sneaker')

  const meditateRecs = recommendLifeAssetsByHabitName('每天冥想')
  assert.equal(meditateRecs[0]?.id, 'life.meditation_leaf')

  const decorItems = searchLifeAssets({ category: 'decor' })
  assert.equal(decorItems.length, 8)

  const englishSearch = searchLifeAssets({ query: 'pomodoro' })
  assert.ok(englishSearch.some((item) => item.id === 'life.tomato_timer'))
})

test('AA2-006: legacy HabitIconId normalization preserves all 8 icons plus flower-yellow migration', () => {
  for (const [legacyId, semanticId] of Object.entries(LEGACY_HABIT_ICON_TO_SEMANTIC_ID)) {
    assert.equal(normalizeHabitIconSemanticId(legacyId), semanticId)
  }
  assert.equal(normalizeHabitIconSemanticId('flower-yellow'), 'decor.bear_yellow')
  assert.equal(normalizeHabitIconSemanticId('life.book_open'), 'life.book_open')
  assert.equal(normalizeHabitIconSemanticId('unknown-garbage'), 'decor.flower_pink')
  assert.equal(normalizeHabitIconSemanticId(undefined), 'decor.flower_pink')
})
