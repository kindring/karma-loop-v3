import type { ReactNode } from 'react'

interface PageIntroProps {
  eyebrow?: string
  title: string
  description: string
  children?: ReactNode
}

export function PageIntro({
  eyebrow,
  title,
  description,
  children,
}: PageIntroProps) {
  return (
    <section className="animate-enter">
      {eyebrow ? (
        <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-accent uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="sd-editorial-heading text-3xl font-semibold tracking-tight md:text-[34px]">
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-secondary">{description}</p>
      {children}
    </section>
  )
}
