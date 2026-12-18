export interface TimelineItem {
  id: string
  type: 'check-in' | 'transaction' | 'event' | 'wish'
  title: string
  occurredAt: string
  karmaPoints?: number
  amount?: number
  currency?: string
  checkInId?: string
  transactionId?: string
  eventRecordId?: string
  note?: string
}
