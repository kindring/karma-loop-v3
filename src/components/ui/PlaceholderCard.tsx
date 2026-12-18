import type { ReactNode } from 'react'

interface PlaceholderCardProps {
  title: string
  children: ReactNode
}

export function PlaceholderCard({ title, children }: PlaceholderCardProps) {
  return (
    <section className="card mt-8">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-3 text-sm leading-6 text-secondary">{children}</div>
    </section>
  )
}
