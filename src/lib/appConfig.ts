import { apiRequest } from './api'

export const DEFAULT_FEEDBACK_EMAIL = '2460131004@qq.com'

export interface AppPublicConfig {
  feedbackEmail: string
}

export async function fetchAppPublicConfig(): Promise<AppPublicConfig> {
  const data = await apiRequest<Partial<AppPublicConfig>>('/api/app-config')
  const email =
    typeof data.feedbackEmail === 'string' && data.feedbackEmail.trim()
      ? data.feedbackEmail.trim()
      : DEFAULT_FEEDBACK_EMAIL
  return { feedbackEmail: email }
}

export async function updateFeedbackEmail(
  feedbackEmail: string,
): Promise<AppPublicConfig> {
  return apiRequest<AppPublicConfig>('/api/app-config', {
    method: 'PUT',
    body: JSON.stringify({ feedbackEmail: feedbackEmail.trim() }),
  })
}
