import {
  selectKarmaTotal,
  selectTodayKarma,
  usePrototypeStore,
} from './usePrototypeStore'

import { demoTags } from '../mocks/demoData'
import { buildExportRecords, formatFullBackupToJson } from '../lib/exportData'
import { buildUnifiedTimeline } from '../lib/recordManagement'
import { formatTransactionCategory } from '../lib/transactionSubcategories'
import { sortedExpenseShortcuts } from '../lib/expenseShortcuts'

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`Assertion Failed: ${message}`)
}

function resetFacts() {
  usePrototypeStore.setState({
    transactions: [],
    eventRecords: [],
    karmaEntries: [],
    baseKarmaTotal: 0,
    baseTodayKarma: 0,
    checkIns: [],
    tags: [...demoTags],
    customSubcategories: {},
    customCategories: [],
    shortcutRules: {},
  })
}

export function runRecordFactTestVectors() {
  let passed = 0
  let total = 0
  const positiveTag = usePrototypeStore
    .getState()
    .tags.find((tag) => tag.karmaPoints !== 0)
  assert(Boolean(positiveTag), 'fixture contains a non-zero Karma tag')

  resetFacts()
  total += 1
  const transactionNow = new Date()
  const transactionSucceeded = usePrototypeStore.getState().addTransaction(
    {
      amount: 23.5,
      category: '餐饮',
      note: ' 午餐 ',
      tagIds: [positiveTag!.id, positiveTag!.id, 'unknown'],
      occurredAtLocal: '',
    },
    transactionNow,
  )
  const transactionState = usePrototypeStore.getState()
  const transaction = transactionState.transactions[0]
  const transactionEntry = transactionState.karmaEntries[0]
  assert(
    transactionSucceeded &&
      transaction?.type === 'expense' &&
      transaction.currency === 'CNY' &&
      transaction.amount === 23.5 &&
      transaction.category === '餐饮' &&
      transaction.note === '午餐' &&
      transaction.tagIds.join() === positiveTag!.id &&
      transaction.occurredAt === transactionNow.toISOString() &&
      transactionEntry?.source.recordId === transaction.id &&
      transactionEntry.occurredAt === transaction.occurredAt &&
      transactionEntry.points === positiveTag!.karmaPoints,
    'AC-RF-001/003/004/010 writes an expense and matching Karma fact atomically',
  )
  passed += 1

  total += 1
  const snapshottedPoints = transactionEntry!.points
  usePrototypeStore.setState((state) => ({
    tags: state.tags.map((tag) =>
      tag.id === positiveTag!.id
        ? { ...tag, karmaPoints: tag.karmaPoints + 100 }
        : tag,
    ),
  }))
  assert(
    selectKarmaTotal(usePrototypeStore.getState()) === snapshottedPoints &&
      selectTodayKarma(usePrototypeStore.getState()) === snapshottedPoints,
    'AC-RF-005 totals use the saved Karma snapshot',
  )
  passed += 1

  // TS-001/002/004/007：子类型与标签分离，同一天多笔消费各自保存。
  total += 1
  resetFacts()
  const store = usePrototypeStore.getState()
  const custom = store.addOrReuseSubcategory('餐饮', ' 下午茶 ')
  const reused = store.addOrReuseSubcategory('餐饮', '下午茶')
  const otherCategory = store.addOrReuseSubcategory('交通', '下午茶')
  const noon = store.addTransaction(
    {
      amount: 20,
      category: '餐饮',
      subcategory: '午餐',
      tagIds: [],
      occurredAtLocal: '2026-11-03T12:00',
    },
    new Date(2026, 10, 3, 17),
  )
  const afternoon = store.addTransaction(
    {
      amount: 15.6,
      category: '餐饮',
      subcategory: '咖啡',
      tagIds: [],
      occurredAtLocal: '2026-11-03T16:00',
    },
    new Date(2026, 10, 3, 17),
  )
  const subtypeState = usePrototypeStore.getState()
  const exported = buildExportRecords(
    subtypeState.transactions,
    [],
    [],
    [],
    subtypeState.karmaEntries,
  )
  const timeline = buildUnifiedTimeline(
    [],
    subtypeState.transactions,
    [],
    subtypeState.karmaEntries,
    [],
  )
  assert(
    custom === '下午茶' &&
      reused === '下午茶' &&
      otherCategory === '下午茶' &&
      subtypeState.customSubcategories['餐饮']?.length === 1 &&
      subtypeState.customSubcategories['交通']?.length === 1 &&
      noon &&
      afternoon &&
      subtypeState.transactions.length === 2 &&
      subtypeState.eventRecords.length === 0 &&
      subtypeState.transactions[0]?.subcategory === '咖啡' &&
      subtypeState.transactions[0]?.amount === 15.6 &&
      subtypeState.transactions[0]?.occurredAt ===
        new Date(2026, 10, 3, 16).toISOString() &&
      subtypeState.transactions[1]?.subcategory === '午餐' &&
      subtypeState.transactions[1]?.amount === 20 &&
      subtypeState.transactions[1]?.occurredAt ===
        new Date(2026, 10, 3, 12).toISOString() &&
      subtypeState.karmaEntries.length === 2 &&
      subtypeState.karmaEntries.every((entry) => entry.points === 0) &&
      exported[0]?.name === '餐饮／咖啡' &&
      exported[1]?.name === '餐饮／午餐' &&
      timeline[0]?.title === '餐饮／咖啡' &&
      timeline[1]?.title === '餐饮／午餐',
    'AC-TS-001/004/005 stores separate transactions and reuses custom options',
  )
  passed += 1

  // CT-002/003/004/007：一笔总金额可归入多条路径，Karma 不按路径重复计分。
  total += 1
  resetFacts()
  const shoppingStore = usePrototypeStore.getState()
  shoppingStore.addOrReuseSubcategory('餐饮', '水')
  shoppingStore.addOrReuseSubcategory('餐饮', '普通食材')
  const shoppingPaths = [
    { category: '餐饮', subcategory: '水' },
    { category: '餐饮', subcategory: '水果' },
    { category: '餐饮', subcategory: '普通食材' },
  ]
  const shoppingSaved = shoppingStore.addTransaction(
    {
      amount: 50,
      category: '餐饮',
      categoryPaths: [...shoppingPaths, shoppingPaths[0]!],
      tagIds: [positiveTag!.id],
      occurredAtLocal: '',
    },
    new Date(2026, 10, 3, 17),
  )
  const shoppingState = usePrototypeStore.getState()
  const shoppingTransaction = shoppingState.transactions[0]
  const shoppingExport = buildExportRecords(
    shoppingState.transactions,
    [],
    [],
    [],
    shoppingState.karmaEntries,
  )
  const shoppingTimeline = buildUnifiedTimeline(
    [],
    shoppingState.transactions,
    [],
    shoppingState.karmaEntries,
    [],
  )
  assert(
    shoppingSaved &&
      shoppingState.transactions.length === 1 &&
      shoppingState.eventRecords.length === 0 &&
      shoppingTransaction?.amount === 50 &&
      shoppingTransaction.categoryPaths?.length === 3 &&
      shoppingState.karmaEntries.length === 1 &&
      shoppingState.karmaEntries[0]?.points === positiveTag!.karmaPoints &&
      formatTransactionCategory(shoppingTransaction) ===
        '餐饮／水、餐饮／水果、餐饮／普通食材' &&
      shoppingExport[0]?.name === '餐饮／水、餐饮／水果、餐饮／普通食材' &&
      shoppingTimeline[0]?.title === '餐饮／水、餐饮／水果、餐饮／普通食材' &&
      formatTransactionCategory({ category: '餐饮', subcategory: '午餐' }) ===
        '餐饮／午餐',
    'AC-CT-001/002 saves one transaction and one Karma entry for three paths',
  )
  const updatedShopping = usePrototypeStore.getState().updateTransaction(
    {
      id: shoppingTransaction!.id,
      amount: 50,
      category: '餐饮',
      categoryPaths: shoppingPaths.slice(1),
      tagIds: [positiveTag!.id],
      occurredAtLocal: '',
    },
    new Date(2026, 10, 3, 18),
  )
  const editedShoppingState = usePrototypeStore.getState()
  assert(
    updatedShopping &&
      editedShoppingState.transactions.length === 1 &&
      editedShoppingState.transactions[0]?.categoryPaths?.length === 2 &&
      editedShoppingState.transactions[0]?.amount === 50 &&
      editedShoppingState.karmaEntries.length === 1 &&
      editedShoppingState.karmaEntries[0]?.points === positiveTag!.karmaPoints,
    'AC-CT-003 edits paths without splitting the transaction or Karma entry',
  )
  passed += 1

  // ME-001/005：只填金额保存未分类，撤销清除消费及关联 Karma。
  total += 1
  resetFacts()
  const bareSaved = usePrototypeStore.getState().addTransaction(
    {
      amount: 20,
      category: '未分类',
      categoryPaths: [],
      tagIds: [],
      occurredAtLocal: '',
    },
    new Date(2026, 10, 3, 12),
  )
  const bareState = usePrototypeStore.getState()
  const bareId = bareState.transactions[0]?.id
  assert(
    bareSaved &&
      bareState.transactions[0]?.category === '未分类' &&
      bareState.transactions[0]?.categoryPaths?.length === 0 &&
      bareState.karmaEntries[0]?.points === 0 &&
      bareState.notification?.undoTransactionId === bareId,
    'AC-ME-001 saves amount only with an undo action',
  )
  usePrototypeStore.getState().deleteTransaction(bareId!)
  assert(
    usePrototypeStore.getState().transactions.length === 0 &&
      usePrototypeStore.getState().karmaEntries.length === 0,
    'AC-ME-005 undo removes the transaction and Karma entry',
  )
  passed += 1

  // ME-007/008：自定义大类与咖啡标签复用，旧“生活”显示为“日用”。
  total += 1
  resetFacts()
  const categoryStore = usePrototypeStore.getState()
  const pet = categoryStore.addOrReuseCategory(' 宠物 ')
  const samePet = categoryStore.addOrReuseCategory('宠物')
  const coffee = categoryStore.addOrReuseTag('咖啡', 0)
  const reusedCoffee = categoryStore.addOrReuseTag('咖啡', 5)
  const customSaved = categoryStore.addTransaction(
    {
      amount: 15.6,
      category: '宠物',
      categoryPaths: [{ category: '宠物' }],
      tagIds: [coffee.id],
      quickOptionId: 'coffee',
      occurredAtLocal: '',
    },
    new Date(2026, 10, 3, 16),
  )
  const customState = usePrototypeStore.getState()
  assert(
    pet === '宠物' &&
      samePet === '宠物' &&
      customState.customCategories.length === 1 &&
      coffee.id === reusedCoffee.id &&
      coffee.karmaPoints === 0 &&
      customSaved &&
      customState.transactions[0]?.category === '宠物' &&
      customState.karmaEntries[0]?.points === 0 &&
      sortedExpenseShortcuts(customState.transactions)[0]?.id === 'coffee' &&
      formatTransactionCategory({ category: '生活' }) === '日用',
    'AC-ME-006/007/008 reuses custom category and coffee tag with legacy alias',
  )
  passed += 1

  resetFacts()
  total += 1
  const selectedLocalTime = '2026-10-18T08:30'
  const selectedIso = new Date(selectedLocalTime).toISOString()
  const eventSucceeded = usePrototypeStore.getState().addEventRecord(
    {
      title: ' 阅读 ',
      note: ' 完成一章 ',
      tagIds: [],
      occurredAtLocal: selectedLocalTime,
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )
  const eventState = usePrototypeStore.getState()
  assert(
    eventSucceeded &&
      eventState.eventRecords[0]?.title === '阅读' &&
      eventState.eventRecords[0]?.note === '完成一章' &&
      eventState.eventRecords[0]?.occurredAt === selectedIso &&
      eventState.karmaEntries[0]?.occurredAt === selectedIso &&
      eventState.karmaEntries[0]?.points === 0,
    'AC-RF-002/006/010 saves a past local event time and a zero-point entry',
  )
  passed += 1

  total += 1
  const beforeInvalid = usePrototypeStore.getState()
  const invalidAmount = beforeInvalid.addTransaction(
    {
      amount: 0,
      category: '其他',
      tagIds: [],
      occurredAtLocal: '',
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )
  const blankTitle = usePrototypeStore
    .getState()
    .addEventRecord(
      { title: '   ', tagIds: [], occurredAtLocal: '' },
      new Date(2026, 9, 19, 12, 0, 0),
    )
  assert(
    !invalidAmount &&
      !blankTitle &&
      usePrototypeStore.getState().transactions.length ===
        beforeInvalid.transactions.length &&
      usePrototypeStore.getState().eventRecords.length ===
        beforeInvalid.eventRecords.length &&
      usePrototypeStore.getState().karmaEntries.length ===
        beforeInvalid.karmaEntries.length,
    'AC-RF-007 invalid business inputs do not write facts',
  )
  passed += 1

  total += 1
  const beforeFuture = usePrototypeStore.getState()
  const futureSucceeded = beforeFuture.addEventRecord(
    {
      title: '未来事件',
      tagIds: [],
      occurredAtLocal: '2026-10-20T12:00',
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )
  const afterFuture = usePrototypeStore.getState()
  assert(
    !futureSucceeded &&
      afterFuture.eventRecords.length === beforeFuture.eventRecords.length &&
      afterFuture.karmaEntries.length === beforeFuture.karmaEntries.length &&
      afterFuture.notification?.message.includes('晚于当前时间') === true,
    'AC-RF-011 rejects a future local time without writing facts',
  )
  passed += 1

  // 新增测试：RM-001/RM-002 删除记录与 Karma 级联删除
  total += 1
  resetFacts()
  usePrototypeStore.getState().addTransaction(
    {
      amount: 50,
      category: '餐饮',
      tagIds: [positiveTag!.id],
      occurredAtLocal: '',
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )
  const addedTx = usePrototypeStore.getState().transactions[0]
  assert(
    Boolean(addedTx) &&
      usePrototypeStore.getState().transactions.length === 1 &&
      usePrototypeStore.getState().karmaEntries.length === 1 &&
      selectKarmaTotal(usePrototypeStore.getState()) ===
        positiveTag!.karmaPoints,
    'pre-condition: 1 transaction added',
  )
  usePrototypeStore.getState().deleteTransaction(addedTx!.id)
  assert(
    usePrototypeStore.getState().transactions.length === 0 &&
      usePrototypeStore.getState().karmaEntries.length === 0 &&
      selectKarmaTotal(usePrototypeStore.getState()) === 0,
    'AC-RM-001 deleteTransaction removes transaction and cascaded KarmaEntry',
  )
  passed += 1

  // 新增测试：RM-003/RM-004 更新记录与 Karma 联动重算
  total += 1
  resetFacts()
  usePrototypeStore.getState().addEventRecord(
    {
      title: '跑步',
      tagIds: [],
      occurredAtLocal: '',
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )
  const addedEvent = usePrototypeStore.getState().eventRecords[0]
  assert(Boolean(addedEvent), 'event added successfully')
  assert(
    usePrototypeStore.getState().karmaEntries[0]?.points === 0,
    'initial event has 0 karma points',
  )
  usePrototypeStore.getState().updateEventRecord(
    {
      id: addedEvent!.id,
      title: '长跑 5 公里',
      tagIds: [positiveTag!.id],
      occurredAtLocal: '',
    },
    new Date(2026, 9, 19, 12, 0, 0),
  )

  const updatedEventState = usePrototypeStore.getState()
  assert(
    updatedEventState.eventRecords[0]?.title === '长跑 5 公里' &&
      updatedEventState.eventRecords[0]?.tagIds.includes(positiveTag!.id) &&
      updatedEventState.karmaEntries[0]?.points === positiveTag!.karmaPoints &&
      selectKarmaTotal(updatedEventState) === positiveTag!.karmaPoints,
    'AC-RM-004 updateEventRecord recalculates Karma and syncs totals',
  )
  passed += 1

  total += 1
  const eventNow = new Date(2026, 9, 20, 12, 0)
  const eventId = addedEvent!.id
  const withDuration = usePrototypeStore.getState().updateEventRecord({
    id: eventId, title: '长跑 5 公里', note: '跨日完成',
    tagIds: [positiveTag!.id],
    startedAtLocal: '2026-10-19T23:30',
    occurredAtLocal: '2026-10-20T00:30',
  }, eventNow)
  const durationState = usePrototypeStore.getState()
  const durationEvent = durationState.eventRecords.find((item) => item.id === eventId)!
  const eventExport = buildExportRecords(durationState.transactions, durationState.eventRecords, durationState.checkIns, [], durationState.karmaEntries).find((item) => item.id === eventId)
  const backupWithDuration = formatFullBackupToJson(durationState)
  assert(
    withDuration && durationEvent.startedAt === new Date(2026, 9, 19, 23, 30).toISOString() &&
      durationEvent.occurredAt === new Date(2026, 9, 20, 0, 30).toISOString() &&
      durationEvent.note === '跨日完成' &&
      durationState.karmaEntries.filter((entry) => entry.source.recordId === eventId).length === 1 &&
      durationState.karmaEntries.find((entry) => entry.source.recordId === eventId)?.occurredAt === durationEvent.occurredAt &&
      eventExport?.startedAt === durationEvent.startedAt && eventExport.endedAt === durationEvent.occurredAt &&
      backupWithDuration.includes(durationEvent.startedAt),
    'AC-ED-002/004 stores one cross-day event and Karma entry, and exports both endpoints',
  )
  const beforeInvalidDuration = usePrototypeStore.getState()
  const invalidDuration = beforeInvalidDuration.updateEventRecord({
    id: eventId, title: 'should not save', tagIds: [],
    startedAtLocal: '2026-10-20T01:30', occurredAtLocal: '2026-10-20T00:30',
  }, eventNow)
  assert(!invalidDuration && usePrototypeStore.getState().eventRecords.find((item) => item.id === eventId)?.title === durationEvent.title,
    'AC-ED-003 rejects an end before the start without changing the event')
  const clearedDuration = usePrototypeStore.getState().updateEventRecord({
    id: eventId, title: durationEvent.title, note: durationEvent.note,
    tagIds: durationEvent.tagIds, startedAtLocal: '',
    occurredAtLocal: '2026-10-20T00:30',
  }, eventNow)
  assert(clearedDuration && !usePrototypeStore.getState().eventRecords.find((item) => item.id === eventId)?.startedAt,
    'AC-ED-003 clearing start restores a point event')
  passed += 1

  resetFacts()
  total += 1
  const aliasStore = usePrototypeStore.getState()
  const aliasedTag = aliasStore.addTag({
    name: '翻译标签',
    karmaPoints: 0,
    searchTerms: ['translation', 'fy'],
  })
  const updatedAlias = usePrototypeStore.getState().updateTag(aliasedTag.id, {
    name: '翻译标签',
    karmaPoints: 1,
  })
  const savedAlias = usePrototypeStore
    .getState()
    .tags.find((tag) => tag.id === aliasedTag.id)
  const backup = JSON.parse(
    formatFullBackupToJson(usePrototypeStore.getState()),
  ) as {
    data: { tags: Array<{ id: string; searchTerms?: string[] }> }
  }
  assert(
    updatedAlias &&
      savedAlias?.searchTerms?.join() === 'translation,fy' &&
      backup.data.tags
        .find((tag) => tag.id === aliasedTag.id)
        ?.searchTerms?.join() === 'translation,fy',
    'TV-RT-018/019 preserves search terms on edit and full backup',
  )
  passed += 1

  resetFacts()
  const categoryManager = usePrototypeStore.getState()
  categoryManager.addOrReuseCategory('宠物')
  categoryManager.addOrReuseSubcategory('宠物', '猫粮')
  categoryManager.addOrReuseSubcategory('宠物', '玩具')
  categoryManager.saveShortcutRule('pet', {
    categoryPaths: [{ category: '宠物', subcategory: '猫粮' }],
    tagIds: [],
    note: '',
  })
  categoryManager.addTransaction(
    {
      amount: 30,
      category: '宠物',
      categoryPaths: [
        { category: '宠物', subcategory: '猫粮' },
        { category: '餐饮', subcategory: '水果' },
      ],
      tagIds: [],
      occurredAtLocal: '',
    },
    new Date(2026, 10, 4, 12),
  )
  const originalCategoryTransaction =
    usePrototypeStore.getState().transactions[0]!
  const originalPoints = usePrototypeStore.getState().karmaEntries[0]!.points

  total += 1
  assert(
    categoryManager.renameCategory('宠物', '宠物用品') &&
      categoryManager.renameSubcategory('宠物用品', '猫粮', '主粮') &&
      !categoryManager.renameCategory('宠物用品', '餐饮'),
    'AC-CT-008 renames custom nodes and rejects built-in duplicate',
  )
  const renamedState = usePrototypeStore.getState()
  const renamedTransaction = renamedState.transactions[0]!
  assert(
    renamedState.customCategories.includes('宠物用品') &&
      renamedState.customSubcategories['宠物用品']?.includes('主粮') === true &&
      renamedTransaction.categoryPaths?.[0]?.category === '宠物用品' &&
      renamedTransaction.categoryPaths?.[0]?.subcategory === '主粮' &&
      renamedTransaction.categoryPaths?.[1]?.subcategory === '水果' &&
      renamedTransaction.category === '宠物用品' &&
      renamedTransaction.subcategory === '主粮' &&
      renamedTransaction.amount === originalCategoryTransaction.amount &&
      renamedState.karmaEntries[0]?.points === originalPoints &&
      renamedState.karmaEntries[0]?.source.label === '宠物用品' &&
      renamedState.shortcutRules.pet?.categoryPaths[0]?.subcategory === '主粮',
    'AC-CT-008 updates paths, compatibility fields, Karma label, and shortcut',
  )
  passed += 1

  total += 1
  assert(
    !categoryManager.deleteSubcategory('宠物用品', '主粮') &&
      !categoryManager.deleteCategory('宠物用品') &&
      !categoryManager.deleteCategory('餐饮') &&
      categoryManager.deleteSubcategory('宠物用品', '玩具'),
    'AC-CT-009 protects used and built-in nodes while removing unused child',
  )
  categoryManager.saveShortcutRule('pet', {
    categoryPaths: [],
    tagIds: [],
    note: '',
  })
  categoryManager.deleteTransaction(renamedTransaction.id)
  assert(
    categoryManager.deleteSubcategory('宠物用品', '主粮') &&
      categoryManager.deleteCategory('宠物用品') &&
      !usePrototypeStore.getState().customCategories.includes('宠物用品'),
    'AC-CT-009 removes unused custom branch',
  )
  passed += 1

  total += 1
  categoryManager.addOrReuseCategory('园艺')
  categoryManager.addOrReuseSubcategory('园艺', '种子')
  assert(
    !categoryManager.renameSubcategory('餐饮', '早餐', '早饭') &&
      !categoryManager.deleteSubcategory('餐饮', '早餐') &&
      categoryManager.deleteCategory('园艺') &&
      !usePrototypeStore.getState().customSubcategories['园艺'],
    'AC-CT-007/009 protects presets and removes unused root with children',
  )
  passed += 1

  return { passed, total }
}

const result = runRecordFactTestVectors()
console.log(`recordFacts test vectors: ${result.passed}/${result.total} passed`)
