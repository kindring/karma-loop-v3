import { Link } from 'react-router-dom'
import {
  APP_CHANGELOG,
  CURRENT_APP_VERSION,
  CURRENT_APP_VERSION_CODE,
} from '../../lib/changelog'
import { APP_LEGAL_INFO } from '../../lib/legalInfo'
import { LandingLayout } from './LandingLayout'

export function AboutPage() {
  return (
    <LandingLayout>
      <div className="mx-auto max-w-4xl space-y-12 px-5 py-12 sm:px-7 sm:py-16">
        <header className="space-y-3">
          <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
            关于项目
          </span>
          <h1 className="sd-editorial-heading text-3xl font-bold text-primary sm:text-4xl">
            关于 {APP_LEGAL_INFO.appEnName}（{APP_LEGAL_INFO.appName}）
          </h1>
          <p className="text-sm leading-relaxed text-secondary sm:text-base">
            Karma Loop
            是一款个人生活管理与成长记录工具。我们希望用温和、克制的方式，陪伴你把日常的习惯、长期愿景、专注时间、生活记录与消费收进同一处安静的空间，让每一次行动与经历都成为成长的积累。
          </p>
        </header>

        <section className="sd-card-bright space-y-4 p-6 sm:p-8">
          <h2 className="sd-editorial-heading text-xl font-bold text-primary">
            我们为什么做 Karma Loop
          </h2>
          <div className="space-y-3 text-sm leading-relaxed text-secondary">
            <p>
              大多数生活工具把重心放在打卡连续天数、效率排名或繁琐的分类记账上，久而久之容易让人产生额外负担。Karma
              Loop 选择回到「生活秩序」与「自我认识」本身：你可以按日、周、月或自定义周期安排节奏，允许补记与调整；记账只输入金额即可保存，分类与标签保持独立；数据用于看见自己的真实轨迹，而不是评判自己。
            </p>
            <p>
              当前已正式上线的功能涵盖：习惯养成与计划、长期愿景、专注计时（支持暂停与耗时统计）、生活记录、极简个人记账、Karma
              标签反馈、心愿商城、全量生活时间线与周度生活报告，并支持 Web、PWA 与
              Android 客户端协同使用。
            </p>
          </div>
        </section>

        <section id="changelog" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="sd-editorial-heading text-xl font-bold text-primary sm:text-2xl">
              版本更新记录
            </h2>
            <span className="rounded-md bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-strong tabular-nums">
              当前版本 v{CURRENT_APP_VERSION}（build {CURRENT_APP_VERSION_CODE}）
            </span>
          </div>

          <div className="space-y-4">
            {APP_CHANGELOG.map((entry) => (
              <article
                key={`${entry.versionName}-${entry.versionCode}`}
                className="sd-card-bright space-y-3 p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft/70 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-primary tabular-nums">
                      v{entry.versionName}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      build {entry.versionCode}
                    </span>
                    <span className="text-xs font-medium text-accent-strong">
                      · {entry.summary}
                    </span>
                  </div>
                  <time className="text-xs text-muted tabular-nums">
                    {entry.date}
                  </time>
                </div>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-secondary">
                  {entry.items.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className="sd-card-quiet flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-primary">
              想进一步了解如何上手或数据如何保存？
            </h2>
            <p className="text-xs text-secondary">
              可查看最小上手指南，或阅读完整的隐私与数据说明。
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/guide"
              className="inline-flex min-h-11 items-center rounded-xl border border-soft bg-card px-4 text-sm font-semibold text-primary hover:bg-subtle"
            >
              使用指南
            </Link>
            <Link
              to="/privacy"
              className="inline-flex min-h-11 items-center rounded-xl border border-soft bg-card px-4 text-sm font-semibold text-primary hover:bg-subtle"
            >
              隐私与数据
            </Link>
          </div>
        </section>
      </div>
    </LandingLayout>
  )
}
