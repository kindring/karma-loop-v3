import {
  applyShopAction,
  fulfillWish,
  getData,
  getRevisionDiffs,
  listActiveTimerTombstoneIds,
  normalizeData,
  recordTimerTombstones,
  shopFactsUnchanged,
  updateData,
  withImmediateTransaction,
} from './db.mjs'
import { ApiError, ErrorCode } from './api.mjs'
import { validateTimerTransitions } from './activity-domain.mjs'
import {
  applyDataPatch,
  computeDataDigests,
  computeDataPatch,
  computeDataSummary,
  mergeDataPatches,
  sliceBootstrapData,
  sliceCollectionPage,
  stableStringify,
} from './data-diff.mjs'
import { inferChangedDomainsFromPatch } from './sync-bus.mjs'

export function createDataService(db, { onDataCommitted } = {}) {
  return {
    read(userId) {
      const snapshot = getData(db, userId)
      const normalized = normalizeData(snapshot.data) ?? snapshot.data
      return {
        revision: snapshot.revision,
        syncEpoch: snapshot.syncEpoch,
        supportsConflictEpoch: true,
        payload: normalized,
        digests: computeDataDigests(normalized),
        summary: computeDataSummary(normalized),
      }
    },
    readBootstrap(userId, { limit = 50 } = {}) {
      const snapshot = getData(db, userId)
      const normalized = normalizeData(snapshot.data) ?? snapshot.data
      const sliced = sliceBootstrapData(normalized, { limit })
      return {
        revision: snapshot.revision,
        syncEpoch: snapshot.syncEpoch,
        ...sliced,
      }
    },
    readPage(
      userId,
      { collection = 'all', offset = 0, limit = 100, from = '', to = '' } = {},
    ) {
      const snapshot = getData(db, userId)
      const normalized = normalizeData(snapshot.data) ?? snapshot.data
      try {
        const page = sliceCollectionPage(normalized, {
          collection,
          offset,
          limit,
          from,
          to,
        })
        return {
          accountId: userId,
          revision: snapshot.revision,
          syncEpoch: snapshot.syncEpoch,
          ...page,
        }
      } catch (error) {
        if (error?.status === 400) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, error.message)
        }
        throw error
      }
    },
    readDiff(userId, { sinceRevision, sinceEpoch, digest = '' } = {}) {
      const snapshot = getData(db, userId)
      const normalized = normalizeData(snapshot.data) ?? snapshot.data
      const digests = computeDataDigests(normalized)
      const summary = computeDataSummary(normalized)
      const syncEpoch = snapshot.syncEpoch
      const parsedSince = Number(sinceRevision)
      const cleanDigest = typeof digest === 'string' ? digest.trim() : ''

      if (sinceEpoch !== undefined && sinceEpoch !== null && sinceEpoch !== '') {
        const parsedEpoch = Number(sinceEpoch)
        if (!Number.isSafeInteger(parsedEpoch) || parsedEpoch !== syncEpoch) {
          return {
            status: 'full-sync-required',
            reason: 'epoch-changed',
            revision: snapshot.revision,
            syncEpoch,
            digests,
            summary,
          }
        }
      }

      if (!Number.isSafeInteger(parsedSince) || parsedSince < 0) {
        return {
          status: 'full-sync-required',
          reason: 'invalid-revision',
          revision: snapshot.revision,
          syncEpoch,
          digests,
          summary,
        }
      }

      if (parsedSince === snapshot.revision) {
        if (!cleanDigest || cleanDigest === digests.overall) {
          return {
            status: 'up-to-date',
            revision: snapshot.revision,
            syncEpoch,
            digests,
            summary,
          }
        }
        return {
          status: 'full-sync-required',
          reason: 'digest-mismatch',
          revision: snapshot.revision,
          syncEpoch,
          digests,
          summary,
        }
      }

      if (parsedSince > snapshot.revision) {
        return {
          status: 'full-sync-required',
          reason: 'client-ahead',
          revision: snapshot.revision,
          syncEpoch,
          digests,
          summary,
        }
      }

      const chain = getRevisionDiffs(db, userId, parsedSince, snapshot.revision)
      if (!chain) {
        return {
          status: 'full-sync-required',
          reason: 'history-gap',
          revision: snapshot.revision,
          syncEpoch,
          digests,
          summary,
        }
      }

      const patch = mergeDataPatches(chain.map((entry) => entry.diff))
      return {
        status: 'diff',
        fromRevision: parsedSince,
        revision: snapshot.revision,
        syncEpoch,
        digests,
        summary,
        patch,
      }
    },
    applyDiff(userId, body) {
      const baseRevision = body?.baseRevision
      const baseEpoch = body?.baseEpoch
      const patch = body?.patch
      const clientDigest =
        typeof body?.clientDigest === 'string' ? body.clientDigest.trim() : ''
      if (
        !Number.isSafeInteger(baseRevision) ||
        baseRevision < 0 ||
        (baseEpoch !== undefined &&
          (!Number.isSafeInteger(baseEpoch) || baseEpoch < 1)) ||
        !patch ||
        typeof patch !== 'object'
      ) {
        throw new ApiError(400, ErrorCode.INVALID_REQUEST, '增量同步参数无效')
      }
      const txResult = withImmediateTransaction(db, () => {
        const nowMs = Date.now()
        const current = getData(db, userId)
        if (current && baseEpoch !== undefined && current.syncEpoch !== baseEpoch) {
          throw new ApiError(
            409,
            ErrorCode.REVISION_CONFLICT,
            '服务端数据世代已变化',
            { reason: 'epoch-changed', revision: current.revision, syncEpoch: current.syncEpoch },
          )
        }
        if (!current || current.revision !== baseRevision) {
          throw new ApiError(
            409,
            ErrorCode.REVISION_CONFLICT,
            '数据已在另一设备更新',
            { revision: current?.revision },
          )
        }
        const baseNormalized = normalizeData(current.data)
        const patched = applyDataPatch(baseNormalized, patch)
        const nextPayload = normalizeData(patched)
        if (!nextPayload) {
          throw new ApiError(400, ErrorCode.INVALID_REQUEST, '增量补丁结果结构无效')
        }
        if (!shopFactsUnchanged(baseNormalized, nextPayload)) {
          throw new ApiError(
            409,
            ErrorCode.CONFLICT,
            '商城兑换记录不可通过普通同步修改',
          )
        }
        const timerGuard = validateTimerTransitions(baseNormalized, nextPayload, {
          deletedTimerIds: listActiveTimerTombstoneIds(db, userId, nowMs),
        })
        if (!timerGuard.ok) {
          throw new ApiError(
            timerGuard.status,
            timerGuard.code,
            timerGuard.message,
            {
              reason: timerGuard.reason,
              timerId: timerGuard.timerId,
              revision: current.revision,
              currentTimer: timerGuard.currentTimer,
            },
          )
        }
        const nextDigests = computeDataDigests(nextPayload)
        if (clientDigest && clientDigest !== nextDigests.overall) {
          throw new ApiError(
            409,
            ErrorCode.REVISION_CONFLICT,
            '本地与服务端数据摘要不一致，需要重新对账',
            { revision: current.revision, serverDigest: nextDigests.overall },
          )
        }
        if (stableStringify(baseNormalized) === stableStringify(nextPayload)) {
          return { revision: current.revision, digests: nextDigests }
        }
        const nextRevision = updateData(db, userId, baseRevision, nextPayload)
        if (nextRevision === null) {
          throw new ApiError(
            409,
            ErrorCode.REVISION_CONFLICT,
            '数据已在另一设备更新',
            { revision: getData(db, userId)?.revision },
          )
        }
        if (timerGuard.newlyDeletedTimerIds.length > 0) {
          recordTimerTombstones(db, userId, timerGuard.newlyDeletedTimerIds, {
            deletedAt: new Date(nowMs).toISOString(),
            deletedRevision: nextRevision,
            reason: 'delete',
            nowMs,
          })
        }
        return {
          revision: nextRevision,
          digests: nextDigests,
          nextPayload,
          changedDomains: inferChangedDomainsFromPatch(patch),
        }
      })
      if (txResult.nextPayload) {
        onDataCommitted?.(userId, {
          revision: txResult.revision,
          data: txResult.nextPayload,
          changedDomains: txResult.changedDomains,
        })
      }
      return {
        revision: txResult.revision,
        digests: txResult.digests,
      }
    },
    write(userId, body, importMode = false) {
      const revision = importMode ? 0 : body?.revision
      const payload = normalizeData(body?.payload)
      if (!Number.isSafeInteger(revision) || revision < 0 || !payload)
        throw new ApiError(400, ErrorCode.INVALID_REQUEST, '数据版本或结构无效')
      const txResult = withImmediateTransaction(db, () => {
        const nowMs = Date.now()
        let newlyDeletedTimerIds = []
        let changedDomains = ['all']
        if (!importMode) {
          const current = getData(db, userId)
          if (current?.revision === revision) {
            const baseNormalized = normalizeData(current.data)
            if (!shopFactsUnchanged(baseNormalized, payload)) {
              throw new ApiError(
                409,
                ErrorCode.CONFLICT,
                '商城兑换记录不可通过普通同步修改',
              )
            }
            const timerGuard = validateTimerTransitions(baseNormalized, payload, {
              deletedTimerIds: listActiveTimerTombstoneIds(db, userId, nowMs),
            })
            if (!timerGuard.ok) {
              throw new ApiError(
                timerGuard.status,
                timerGuard.code,
                timerGuard.message,
                {
                  reason: timerGuard.reason,
                  timerId: timerGuard.timerId,
                  revision: current.revision,
                  currentTimer: timerGuard.currentTimer,
                },
              )
            }
            if (stableStringify(baseNormalized) === stableStringify(payload)) {
              return { revision: current.revision }
            }
            newlyDeletedTimerIds = timerGuard.newlyDeletedTimerIds
            changedDomains = inferChangedDomainsFromPatch(
              computeDataPatch(baseNormalized, payload),
            )
          }
        }
        const nextRevision = updateData(db, userId, revision, payload)
        if (nextRevision === null)
          throw new ApiError(
            409,
            ErrorCode.REVISION_CONFLICT,
            '数据已在另一设备更新',
            {
              revision: getData(db, userId)?.revision,
            },
          )
        if (newlyDeletedTimerIds.length > 0) {
          recordTimerTombstones(db, userId, newlyDeletedTimerIds, {
            deletedAt: new Date(nowMs).toISOString(),
            deletedRevision: nextRevision,
            reason: 'delete',
            nowMs,
          })
        }
        return { revision: nextRevision, nextPayload: payload, changedDomains }
      })
      if (txResult.nextPayload) {
        onDataCommitted?.(userId, {
          revision: txResult.revision,
          data: txResult.nextPayload,
          changedDomains: txResult.changedDomains,
        })
      }
      return { revision: txResult.revision }
    },
    shopAction(userId, body) {
      const { revision, type, id } = body ?? {}
      if (!Number.isSafeInteger(revision) || revision < 0 ||
          !['wish', 'asset'].includes(type) || typeof id !== 'string' || !id)
        throw new ApiError(400, ErrorCode.INVALID_REQUEST, '商城操作参数无效')
      const result = applyShopAction(db, userId, revision, type, id)
      if (result.error === 'revision')
        throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据已在另一设备更新', { revision: result.revision })
      if (result.error === 'balance')
        throw new ApiError(409, ErrorCode.CONFLICT, 'Karma 不足')
      if (result.error)
        throw new ApiError(409, ErrorCode.CONFLICT, '目标已兑换或不存在')
      onDataCommitted?.(userId, {
        revision: result.revision,
        data: result.payload,
        changedDomains: ['shop', 'karma'],
      })
      return result
    },
    fulfillWish(userId, body) {
      const { revision, id } = body ?? {}
      if (!Number.isSafeInteger(revision) || revision < 0 || typeof id !== 'string' || !id)
        throw new ApiError(400, ErrorCode.INVALID_REQUEST, '兑现参数无效')
      const result = fulfillWish(db, userId, revision, id)
      if (result.error === 'revision')
        throw new ApiError(409, ErrorCode.REVISION_CONFLICT, '数据已在另一设备更新', { revision: result.revision })
      if (result.error)
        throw new ApiError(409, ErrorCode.CONFLICT, '奖票不存在或已兑现')
      onDataCommitted?.(userId, {
        revision: result.revision,
        data: result.payload,
        changedDomains: ['shop'],
      })
      return result
    },
  }
}
