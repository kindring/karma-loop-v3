import type { Tag } from '../types/domain'
import {
  buildRecordTagPrototypeResult,
  calculateTagKarmaPreview,
  filterTagsByFuzzyQuery,
  findSameNameTag,
  fuzzyMatchTagName,
  parseKarmaInput,
  recentUsedTags,
  toggleTagSelection,
} from './recordTags'

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`Assertion Failed: ${message}`)
}

const tags: Tag[] = [
  { id: 'a', name: ' Focus ', color: '#000', karmaPoints: 2 },
  { id: 'b', name: '每日坚持运动', color: '#111', karmaPoints: -1 },
  { id: 'c', name: '零分', color: '#222', karmaPoints: 0 },
]

export function runRecordTagTestVectors() {
  let passed = 0
  let total = 0

  total += 1
  assert(
    recentUsedTags(
      tags,
      [
        { occurredAt: '2026-11-03T12:00:00Z', tagIds: ['a', 'b'] },
        { occurredAt: '2026-11-02T12:00:00Z', tagIds: ['c'] },
      ],
      [{ occurredAt: '2026-11-03T16:00:00Z', tagIds: ['c', 'a'] }],
      2,
    )
      .map((tag) => tag.id)
      .join() === 'c,a',
    'ME-012 returns distinct recent tags across expenses and events',
  )
  passed += 1

  const sevenTags: Tag[] = 'abcdefg'.split('').map((id) => ({
    id, name: `记录标签${id}`, color: '#000', karmaPoints: 0,
  }))
  const sevenRecent = [{ occurredAt: '2026-11-26T12:00:00Z', tagIds: sevenTags.map((tag) => tag.id) }]
  total += 1
  assert(
    recentUsedTags(sevenTags, sevenRecent, [], 5, ['a', 'b']).map((tag) => tag.id).join() === 'c,d,e,f,g',
    'TV-RT-020 excludes selected tags before limiting five recent candidates',
  )
  passed += 1

  total += 1
  assert(
    recentUsedTags(sevenTags, [{ ...sevenRecent[0]!, tagIds: ['a', 'b'] }], [], 5).length === 2 &&
      recentUsedTags(sevenTags, [], [], 5).length === 0,
    'TV-RT-021 shows only available recent candidates',
  )
  passed += 1

  total += 1
  assert(
    filterTagsByFuzzyQuery(sevenTags, '记录标签').length === 7,
    'TV-RT-022 search matches are not limited by recent candidates',
  )
  passed += 1

  total += 1
  assert(
    JSON.stringify(toggleTagSelection([], 'a')) === JSON.stringify(['a']),
    'TV-RT-001 appends selection',
  )
  passed += 1

  total += 1
  assert(
    JSON.stringify(toggleTagSelection(['a'], 'b')) ===
      JSON.stringify(['a', 'b']),
    'TV-RT-002 preserves existing selection',
  )
  passed += 1

  total += 1
  assert(
    JSON.stringify(toggleTagSelection(['a', 'b'], 'a')) ===
      JSON.stringify(['b']),
    'TV-RT-003 removes only toggled selection',
  )
  passed += 1

  total += 1
  assert(
    findSameNameTag(tags, 'focus')?.id === 'a' &&
      findSameNameTag(tags, ' FOCUS ')?.karmaPoints === 2,
    'TV-RT-010/012 reuses normalized old tag configuration',
  )
  passed += 1

  total += 1
  assert(
    fuzzyMatchTagName('每日坚持运动', '每运动'),
    'TV-RT-013 ordered fuzzy match',
  )
  passed += 1

  total += 1
  assert(
    !fuzzyMatchTagName('每日运动', '运每'),
    'TV-RT-014 rejects reversed query',
  )
  passed += 1

  total += 1
  assert(
    filterTagsByFuzzyQuery(tags, '每运动')
      .map((tag) => tag.id)
      .join() === 'b',
    'RT-014/016 filters candidates outside UI',
  )
  passed += 1

  total += 1
  const multilingualTags: Tag[] = [
    { id: 'lunch', name: '午餐', color: '#333', karmaPoints: 0 },
    {
      id: 'coffee',
      name: '咖啡',
      color: '#444',
      karmaPoints: 0,
      searchTerms: ['coffee'],
    },
  ]
  assert(
    ['wucan', 'wc', '午餐', '午'].every((query) =>
      filterTagsByFuzzyQuery(multilingualTags, query).some(
        (tag) => tag.id === 'lunch',
      ),
    ),
    'TV-RT-016/017 matches full pinyin, initials, and Chinese',
  )
  passed += 1

  total += 1
  assert(
    filterTagsByFuzzyQuery(multilingualTags, 'cof')
      .map((tag) => tag.id)
      .join() === 'coffee',
    'TV-RT-018 matches stored English search terms',
  )
  passed += 1

  total += 1
  const negativeKarma = parseKarmaInput('-3')
  assert(
    negativeKarma.ok && negativeKarma.value === -3,
    'TV-TK-005 accepts negative integer',
  )
  passed += 1

  total += 1
  assert(!parseKarmaInput('0.5').ok, 'TV-TK-006 rejects decimal')
  passed += 1

  total += 1
  const karmaPreview = calculateTagKarmaPreview(tags, ['a', 'b', 'c', 'a'])
  assert(
    karmaPreview.points === 1 && karmaPreview.contributions.length === 3,
    'TV-TK-004/008 sums unique positive, negative, and zero values',
  )
  passed += 1

  total += 1
  const prototypeResult = buildRecordTagPrototypeResult(tags, ['a', 'b', 'a'])
  assert(
    prototypeResult.tagIds.join() === 'a,b' &&
      prototypeResult.karma.points === 1,
    'TV-RT-004/006 creates deduplicated prototype payload',
  )
  passed += 1

  return { passed, total }
}

const result = runRecordTagTestVectors()
console.log(`recordTags test vectors: ${result.passed}/${result.total} passed`)
