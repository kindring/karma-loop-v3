import type { ArtPackManifest } from './types'

/**
 * Available Art Packs stored under public/art-packs/<packId>/manifest.json.
 * Adding a new AI-generated pack only requires creating its folder + manifest.json
 * and appending its packId here (zero business component edits).
 */
export const ART_PACK_IDS = [
  'c2-minimal-doodle',
  'c2-soft-pencil',
  'ink-sketch-minimal',
  'fallback-probe',
] as const

export const FORMAL_ART_PACK_IDS = [
  'c2-minimal-doodle',
  'c2-soft-pencil',
] as const

export type FormalArtPackId = (typeof FORMAL_ART_PACK_IDS)[number]

export const DEFAULT_ART_PACK_ID: FormalArtPackId = 'c2-minimal-doodle'

export function isFormalArtPackId(value: unknown): value is FormalArtPackId {
  return (
    typeof value === 'string' &&
    (FORMAL_ART_PACK_IDS as readonly string[]).includes(value)
  )
}

export async function loadArtPackManifest(
  packId: string,
  baseUrl = '/art-packs',
): Promise<ArtPackManifest> {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
  const res = await fetch(`${cleanBase}/${encodeURIComponent(packId)}/manifest.json`)
  if (!res.ok) {
    throw new Error(`无法加载素材包 ${packId} 的 manifest.json（HTTP ${res.status}）`)
  }
  return (await res.json()) as ArtPackManifest
}

export async function loadAllArtPackManifests(
  packIds: readonly string[] = ART_PACK_IDS,
  baseUrl = '/art-packs',
): Promise<ArtPackManifest[]> {
  const results = await Promise.allSettled(
    packIds.map((packId) => loadArtPackManifest(packId, baseUrl)),
  )
  return results.flatMap((result) =>
    result.status === 'fulfilled' ? [result.value] : [],
  )
}
