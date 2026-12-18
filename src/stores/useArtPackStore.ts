import { create } from 'zustand'
import {
  DEFAULT_ART_PACK_ID,
  FORMAL_ART_PACK_IDS,
  isFormalArtPackId,
  loadAllArtPackManifests,
  type ArtPackManifest,
  type FormalArtPackId,
} from '../lib/artAssets'

const ART_PACK_STORAGE_KEY = 'karma_loop_art_pack_v1'
const RECENT_ICONS_STORAGE_KEY = 'karma_loop_recent_habit_icons_v1'
const MAX_RECENT_ICONS = 6

function readStoredPackId(): FormalArtPackId {
  if (typeof window === 'undefined') return DEFAULT_ART_PACK_ID
  try {
    const raw = window.localStorage.getItem(ART_PACK_STORAGE_KEY)
    return isFormalArtPackId(raw) ? raw : DEFAULT_ART_PACK_ID
  } catch {
    return DEFAULT_ART_PACK_ID
  }
}

function readStoredRecentIcons(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(RECENT_ICONS_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, MAX_RECENT_ICONS)
  } catch {
    return []
  }
}

export interface ArtPackState {
  activePackId: FormalArtPackId
  packs: Record<string, ArtPackManifest>
  loading: boolean
  loaded: boolean
  recentIconIds: string[]
  setActivePackId: (packId: FormalArtPackId) => void
  recordRecentIcon: (iconId: string) => void
  ensureLoaded: () => Promise<void>
  setPacksForTest: (packs: Record<string, ArtPackManifest>, activePackId?: FormalArtPackId) => void
}

let inFlightLoad: Promise<void> | null = null

export const useArtPackStore = create<ArtPackState>((set, get) => ({
  activePackId: readStoredPackId(),
  packs: {},
  loading: false,
  loaded: false,
  recentIconIds: readStoredRecentIcons(),

  setActivePackId: (packId) => {
    const next = isFormalArtPackId(packId) ? packId : DEFAULT_ART_PACK_ID
    set({ activePackId: next })
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(ART_PACK_STORAGE_KEY, next)
      } catch {
        /* ignore storage quota errors */
      }
    }
  },

  recordRecentIcon: (iconId) => {
    const trimmed = iconId.trim()
    if (!trimmed) return
    const next = [trimmed, ...get().recentIconIds.filter((id) => id !== trimmed)].slice(
      0,
      MAX_RECENT_ICONS,
    )
    set({ recentIconIds: next })
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(RECENT_ICONS_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore storage quota errors */
      }
    }
  },

  ensureLoaded: async () => {
    if (get().loaded) return
    if (inFlightLoad) return inFlightLoad
    if (typeof fetch !== 'function') return

    set({ loading: true })
    inFlightLoad = loadAllArtPackManifests(FORMAL_ART_PACK_IDS)
      .then((manifests) => {
        const nextPacks: Record<string, ArtPackManifest> = {}
        for (const manifest of manifests) {
          nextPacks[manifest.packId] = manifest
        }
        set({ packs: nextPacks, loading: false, loaded: true })
      })
      .catch(() => {
        set({ loading: false })
      })
      .finally(() => {
        inFlightLoad = null
      })
    return inFlightLoad
  },

  setPacksForTest: (packs, activePackId) => {
    set((state) => ({
      packs,
      loaded: true,
      loading: false,
      activePackId: activePackId ?? state.activePackId,
    }))
  },
}))
