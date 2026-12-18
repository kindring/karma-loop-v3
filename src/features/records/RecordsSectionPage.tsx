import { useSearchParams } from 'react-router-dom'
import { TimelinePage } from '../timeline/TimelinePage'
import { RecordsPage } from './RecordsPage'

export function RecordsSectionPage() {
  const [searchParams] = useSearchParams()
  const showTimeline = searchParams.get('view') === 'timeline'

  return showTimeline ? <TimelinePage /> : <RecordsPage />
}
