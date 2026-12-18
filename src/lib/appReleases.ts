import { apiRequest } from './api'

const DISMISSED_APK_KEY = 'karma_loop_dismissed_apk_id'

export interface AppReleaseEntry {
  id: string
  versionName: string
  versionCode: number
  channel: 'stable' | 'beta'
  fileName: string
  sizeBytes: number
  sha256: string
  releaseNotes: string
  publishedAt: string
  isLatest: boolean
  downloadUrl: string
}

export function formatApkBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function getDismissedAppReleaseId(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_APK_KEY)
  } catch {
    return null
  }
}

export function dismissAppReleaseId(releaseId: string): void {
  try {
    window.localStorage.setItem(DISMISSED_APK_KEY, releaseId)
  } catch {
    // ignore storage failures in private browsing
  }
}

export async function fetchLatestAppRelease(
  channel?: 'stable' | 'beta',
): Promise<AppReleaseEntry | null> {
  const query = channel ? `?channel=${encodeURIComponent(channel)}` : ''
  const data = await apiRequest<{ latest: AppReleaseEntry | null }>(
    `/api/app-releases/latest${query}`,
  )
  return data.latest
}

export async function fetchAppReleases(): Promise<AppReleaseEntry[]> {
  const data = await apiRequest<{ releases: AppReleaseEntry[] }>(
    '/api/app-releases',
  )
  return data.releases
}
