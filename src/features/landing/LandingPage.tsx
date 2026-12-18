import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWebSession } from '../../app/AuthSessionContext'
import { C2MorningScene } from '../../components/soft-doodle/C2ArtAssets'
import {
  fetchLatestAppRelease,
  formatApkBytes,
  type AppReleaseEntry,
} from '../../lib/appReleases'
import { CURRENT_APP_VERSION } from '../../lib/changelog'
import { LandingLayout } from './LandingLayout'
import {
  DAY_TIMELINE,
  FEATURE_SCENARIOS,
  GROWTH_SHOWCASE_ITEMS,
  PERSONAL_DATA_PILLARS,
  PHILOSOPHY_PILLARS,
  ROADMAP_ITEMS,
} from './landingContent'

export function LandingPage() {
  const { status } = useWebSession()
  const isAuthenticated = status === 'authenticated'
  const [latestApk, setLatestApk] = useState<AppReleaseEntry | null>(null)
  const [activeGrowthId, setActiveGrowthId] = useState<
    'timeline' | 'weekly' | 'habits'
  >('timeline')

  useEffect(() => {
    let cancelled = false
    void fetchLatestAppRelease('stable')
      .then((item) => {
        if (!cancelled) setLatestApk(item)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const activeGrowth =
    GROWTH_SHOWCASE_ITEMS.find((item) => item.id === activeGrowthId) ??
    GROWTH_SHOWCASE_ITEMS[0]!

  return (
    <LandingLayout showHomeAnchors>
      {/* Section 1: Hero */}
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-14 sm:px-7 sm:pt-14 sm:pb-20 lg:pt-18 lg:pb-24">
        <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.15fr] lg:gap-12">
          <div className="space-y-6">
            <span className="inline-flex items-center rounded-full bg-accent-soft px-3.5 py-1 text-xs font-semibold text-accent-strong">
              Karma Loop · 个人生活管理与成长记录工具
            </span>

            <h1 className="sd-editorial-heading text-4xl font-bold leading-tight text-primary sm:text-5xl">
              认真生活，
              <br />
              自在成长。
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-secondary sm:text-lg">
              建立属于自己的生活秩序，让每一次行动与经历，都成为成长的积累。
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                to={isAuthenticated ? '/today' : '/register'}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-accent-strong px-7 text-sm font-semibold text-white transition-opacity hover:opacity-95"
              >
                {isAuthenticated ? '进入今日工作台' : '开始使用'}
              </Link>
              <a
                href="#features"
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-soft bg-card px-6 text-sm font-semibold text-primary transition-colors hover:bg-subtle"
              >
                了解功能
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {!isAuthenticated ? (
                <span>
                  已有账号？
                  <Link
                    to="/login"
                    className="ml-1 font-medium text-accent-strong underline decoration-soft underline-offset-4 hover:text-accent"
                  >
                    直接登录
                  </Link>
                </span>
              ) : null}
              <span>Web · PWA · Android 多端可用</span>
              {latestApk ? (
                <a
                  href={latestApk.downloadUrl}
                  download={latestApk.fileName}
                  className="font-medium text-accent-strong underline decoration-soft underline-offset-4 hover:text-accent"
                >
                  下载 Android v{latestApk.versionName}
                </a>
              ) : null}
            </div>
          </div>

          {/* Real Desktop + Mobile Product Screenshots */}
          <div className="relative pb-6 sm:pr-5 sm:pb-10">
            <figure className="overflow-hidden rounded-2xl border border-soft bg-card shadow-[var(--sd-shadow-hero)]">
              <div className="flex items-center justify-between border-b border-soft/80 bg-subtle/50 px-3.5 py-2 text-[11px] text-muted">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="size-2 rounded-full bg-soft" />
                  <span className="size-2 rounded-full bg-soft" />
                  <span className="size-2 rounded-full bg-soft" />
                </div>
                <span>Karma Loop · 今日工作台</span>
                <span className="tabular-nums">v{CURRENT_APP_VERSION}</span>
              </div>
              <img
                src="/landing/hero-desktop-today.webp"
                alt="Karma Loop 桌面端今日工作台真实界面"
                width={1280}
                height={800}
                fetchPriority="high"
                decoding="async"
                className="block aspect-[16/10] w-full object-cover object-top"
              />
            </figure>

            <figure className="mt-4 overflow-hidden rounded-2xl border border-soft bg-card shadow-[var(--sd-shadow-hero)] sm:absolute sm:right-0 sm:bottom-0 sm:mt-0 sm:w-44 md:w-48">
              <img
                src="/landing/hero-mobile-today.webp"
                alt="Karma Loop 移动端今日工作台真实界面"
                width={390}
                height={760}
                fetchPriority="high"
                decoding="async"
                className="hidden aspect-[9/16] w-full object-cover object-top sm:block"
              />
              <img
                src="/landing/hero-mobile-today.webp"
                alt="Karma Loop 移动端今日工作台真实界面"
                width={390}
                height={760}
                loading="lazy"
                decoding="async"
                className="block aspect-[16/10] w-full object-cover object-top sm:hidden"
              />
            </figure>
          </div>
        </div>
      </section>

      {/* Section 2: Philosophy */}
      <section
        id="philosophy"
        className="border-t border-soft/75 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl space-y-10 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              产品理念
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              生活不只是完成任务。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              很多工具把一天拆成待勾选的待办清单，勾完之后只剩下空落落的列表。Karma
              Loop 关心的是你在意的事、持续的投入，以及生活本身留下的轨迹。
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {PHILOSOPHY_PILLARS.map((item) => (
              <article
                key={item.title}
                className="sd-card-bright flex flex-col gap-3.5 p-6 sm:p-7"
              >
                <div className="grid size-12 place-items-center rounded-2xl bg-subtle">
                  <img
                    src={item.iconSrc}
                    alt=""
                    width={34}
                    height={34}
                    loading="lazy"
                    decoding="async"
                    className="size-8.5 object-contain"
                  />
                </div>
                <h3 className="text-base font-bold text-primary">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-secondary">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Core Features organized by 3 life scenarios */}
      <section
        id="features"
        className="border-t border-soft/75 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl space-y-12 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              核心功能
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              围绕三个生活场景，把日常收进一处安静的空间。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              覆盖习惯养成、愿景计划、专注计时、生活记录、个人记账、Karma
              积分、心愿商城与周期回顾，按需使用，互不打扰。
            </p>
          </div>

          <div className="space-y-12 lg:space-y-16">
            {FEATURE_SCENARIOS.map((scenario, idx) => {
              const reverse = idx === 1
              return (
                <div
                  key={scenario.id}
                  className="grid items-center gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-12"
                >
                  <div
                    className={`space-y-6 ${reverse ? 'lg:order-2' : ''}`}
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-semibold tracking-wider text-accent-strong">
                        {scenario.indexLabel}
                      </p>
                      <h3 className="sd-editorial-heading text-xl font-bold text-primary sm:text-2xl">
                        {scenario.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-secondary">
                        {scenario.subtitle}
                      </p>
                    </div>

                    <div className="space-y-4">
                      {scenario.capabilities.map((cap) => (
                        <div
                          key={cap.name}
                          className="sd-card-quiet flex items-start gap-3.5 p-4"
                        >
                          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle">
                            <img
                              src={cap.iconSrc}
                              alt=""
                              width={28}
                              height={28}
                              loading="lazy"
                              decoding="async"
                              className="size-7 object-contain"
                            />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <h4 className="text-sm font-bold text-primary">
                              {cap.name}
                            </h4>
                            <p className="text-xs leading-relaxed text-secondary sm:text-sm">
                              {cap.summary}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <figure
                    className={`overflow-hidden rounded-2xl border border-soft bg-card shadow-[var(--sd-shadow-calm)] ${
                      reverse ? 'lg:order-1' : ''
                    }`}
                  >
                    <img
                      src={scenario.screenshotSrc}
                      alt={scenario.screenshotAlt}
                      width={1200}
                      height={780}
                      loading="lazy"
                      decoding="async"
                      className="block aspect-[16/10] w-full object-cover object-top"
                    />
                    <figcaption className="border-t border-soft/75 bg-subtle/35 px-4 py-2.5 text-xs text-secondary">
                      {scenario.screenshotCaption}
                    </figcaption>
                  </figure>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Section 4: A Day With Karma Loop */}
      <section
        id="day-in-life"
        className="border-t border-soft/75 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl space-y-10 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              使用场景
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              与 Karma Loop 一起度过一天。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              不需要刻意「管理软件」，只在生活发生的瞬间轻轻留下一笔。
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DAY_TIMELINE.map((step) => (
              <article
                key={`${step.time}-${step.phase}`}
                className="sd-card-bright flex items-start gap-3.5 p-5"
              >
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-subtle">
                  <img
                    src={step.iconSrc}
                    alt=""
                    width={30}
                    height={30}
                    loading="lazy"
                    decoding="async"
                    className="size-7.5 object-contain"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
                    <span className="tabular-nums">{step.time}</span>
                    <span>·</span>
                    <span>{step.phase}</span>
                  </div>
                  <h3 className="text-sm font-bold text-primary">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-secondary sm:text-sm">
                    {step.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Section 5: Reflection & Growth */}
      <section
        id="growth"
        className="border-t border-soft/75 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl space-y-8 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              回顾与成长
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              数据用来认识自己，而不是评判自己。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              没有排行榜，也没有焦虑警告。时间线、生活周报与愿景进展只为你保留一份诚实、安静的自我观察。
            </p>
          </div>

          <div
            role="tablist"
            aria-label="回顾与成长界面切换"
            className="flex flex-wrap gap-2"
          >
            {GROWTH_SHOWCASE_ITEMS.map((item) => {
              const selected = item.id === activeGrowth.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveGrowthId(item.id)}
                  className={`min-h-11 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                    selected
                      ? 'border-accent/40 bg-accent-soft text-accent-strong'
                      : 'border-soft bg-card text-secondary hover:bg-subtle hover:text-primary'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          <div className="grid items-center gap-6 lg:grid-cols-[1.25fr_0.75fr]">
            <figure className="overflow-hidden rounded-2xl border border-soft bg-card shadow-[var(--sd-shadow-calm)]">
              <img
                src={activeGrowth.screenshotSrc}
                alt={activeGrowth.screenshotAlt}
                width={1200}
                height={780}
                loading="lazy"
                decoding="async"
                className="block aspect-[16/10] w-full object-cover object-top"
              />
            </figure>

            <div className="sd-card-bright space-y-3 p-6 sm:p-7">
              <span className="text-xs font-semibold text-accent-strong">
                {activeGrowth.label}
              </span>
              <h3 className="sd-editorial-heading text-xl font-bold text-primary">
                {activeGrowth.title}
              </h3>
              <p className="text-sm leading-relaxed text-secondary">
                {activeGrowth.description}
              </p>
              <div className="pt-2">
                <Link
                  to="/guide"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong underline decoration-soft underline-offset-4 hover:text-accent"
                >
                  查看快速上手指南 →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Multi-platform & Honest Roadmap */}
      <section
        id="platforms"
        className="border-t border-soft/75 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl space-y-8 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              多端体验
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              在你常用的屏幕上，保持同一份安静。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              当前已正式提供 Web、PWA 与 Android 客户端；所有仍在开发或规划中的能力均如实标注。
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="sd-card-bright flex flex-col justify-between gap-4 p-6">
              <div className="space-y-2.5">
                <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-positive">
                  已上线
                </span>
                <h3 className="text-base font-bold text-primary">Web 网页端</h3>
                <p className="text-sm leading-relaxed text-secondary">
                  打开浏览器即可使用，适合大屏整理愿景、查看习惯日历与撰写周度复盘；支持
                  5 套柔和主题与 2 套手绘图标画风自由切换。
                </p>
              </div>
            </article>

            <article className="sd-card-bright flex flex-col justify-between gap-4 p-6">
              <div className="space-y-2.5">
                <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-positive">
                  已上线
                </span>
                <h3 className="text-base font-bold text-primary">
                  PWA 桌面应用
                </h3>
                <p className="text-sm leading-relaxed text-secondary">
                  支持从浏览器一键添加到主屏幕或桌面，以独立窗口启动，并支持网页计时提醒推送。
                </p>
              </div>
            </article>

            <article className="sd-card-bright flex flex-col justify-between gap-4 p-6">
              <div className="space-y-2.5">
                <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-positive">
                  已上线 · v{latestApk?.versionName ?? CURRENT_APP_VERSION}
                </span>
                <h3 className="text-base font-bold text-primary">
                  Android 客户端
                </h3>
                <p className="text-sm leading-relaxed text-secondary">
                  支持纯本机离线使用、云端账号安全同步、原生状态栏适配与系统分享导出。未登录时直接进入精简欢迎界面。
                </p>
              </div>
              {latestApk ? (
                <a
                  href={latestApk.downloadUrl}
                  download={latestApk.fileName}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-soft bg-subtle/70 px-4 text-xs font-semibold text-accent-strong transition-colors hover:border-accent"
                >
                  下载 APK（v{latestApk.versionName} ·{' '}
                  {formatApkBytes(latestApk.sizeBytes)}）
                </a>
              ) : null}
            </article>
          </div>

          <div className="sd-card-quiet space-y-2.5 p-5 text-xs text-secondary sm:text-sm">
            <div className="font-semibold text-primary">演进与规划透明说明</div>
            <ul className="space-y-2">
              {ROADMAP_ITEMS.map((item) => (
                <li
                  key={item.label}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.tone === 'dev'
                        ? 'bg-[#f5efe0] text-[#8c6a32]'
                        : 'bg-subtle text-secondary'
                    }`}
                  >
                    {item.status}
                  </span>
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section 7: Personal Data */}
      <section id="data" className="border-t border-soft/75 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl space-y-8 px-5 sm:px-7">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
              个人数据
            </span>
            <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
              你的生活记录，始终属于你自己。
            </h2>
            <p className="text-sm leading-relaxed text-secondary sm:text-base">
              以下均基于当前已实际实现的账号、同步、备份与导入导出能力说明。
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {PERSONAL_DATA_PILLARS.map((item) => (
              <article key={item.title} className="sd-card-bright space-y-2 p-6">
                <h3 className="text-base font-bold text-primary">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-secondary">
                  {item.description}
                </p>
              </article>
            ))}
          </div>

          <div>
            <Link
              to="/privacy"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong underline decoration-soft underline-offset-4 hover:text-accent"
            >
              阅读完整的隐私与数据说明 →
            </Link>
          </div>
        </div>
      </section>

      {/* Section 8: Final CTA */}
      <section className="border-t border-soft/75 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-7">
          <div className="sd-hero-sunlit flex flex-col items-center justify-between gap-8 p-7 text-center sm:p-11 lg:flex-row lg:text-left">
            <div className="flex flex-col items-center gap-5 sm:flex-row">
              <C2MorningScene className="h-20 w-36 shrink-0" />
              <div className="space-y-2">
                <h2 className="sd-editorial-heading text-2xl font-bold text-primary sm:text-3xl">
                  从今天的一件小事开始。
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-secondary">
                  不需要先准备一份完美的计划，记录下第一个习惯、一段专注或一笔日常消费就足够。
                </p>
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              {isAuthenticated ? (
                <Link
                  to="/today"
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-accent-strong px-7 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                >
                  进入今日工作台
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-soft bg-card px-6 text-sm font-semibold text-primary transition-colors hover:bg-subtle"
                  >
                    登录已有账号
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-accent-strong px-7 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                  >
                    免费注册并开始
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </LandingLayout>
  )
}
