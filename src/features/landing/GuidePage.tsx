import { Link } from 'react-router-dom'
import { useWebSession } from '../../app/AuthSessionContext'
import { LandingLayout } from './LandingLayout'

const GUIDE_STEPS = [
  {
    step: '01',
    title: '注册并进入今日工作台',
    detail:
      '使用邮箱获取验证码即可完成注册。Web 端支持浏览器直接使用或添加到主屏幕（PWA）；Android 客户端也支持先在「本机离线模式」体验，随时再连接云端账号。',
  },
  {
    step: '02',
    title: '建立 1–3 个贴近日常的习惯或愿景',
    detail:
      '在「习惯计划」中新建独立习惯或组合计划，按自己的节奏设置每日、每周、每月或自定义周期，支持计数与计时两种方式；也可以写下一个跨周的长期愿景作为方向。',
  },
  {
    step: '03',
    title: '开始一段专注计时',
    detail:
      '在「今日看板」可以直接从计时习惯开始，或发起一段无标题的快速计时。中途被打断时可随时暂停，回到桌前再继续；结束时会自动沉淀进今日时间线。',
  },
  {
    step: '04',
    title: '随手记录生活与消费',
    detail:
      '点击快捷入口记录一笔日常消费或生活事件：记账只需输入金额即可保存，分类、子分类、标签和备注均为选填；为关心的标签设定 Karma 点数，即可形成温和的正向反馈。',
  },
  {
    step: '05',
    title: '在时间线与周报中回顾成长',
    detail:
      '在「生活记录」切换至全量时间线回看每日轨迹，周末打开「生活周报」浏览一周的行动与花销分布，写下几句复盘小结，或在「心愿商城」兑换一个留给自己的小心愿。',
  },
] as const

export function GuidePage() {
  const { status } = useWebSession()
  const isAuthenticated = status === 'authenticated'

  return (
    <LandingLayout>
      <div className="mx-auto max-w-4xl space-y-10 px-5 py-12 sm:px-7 sm:py-16">
        <header className="space-y-3">
          <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
            使用指南
          </span>
          <h1 className="sd-editorial-heading text-3xl font-bold text-primary sm:text-4xl">
            五步开始使用 Karma Loop
          </h1>
          <p className="text-sm leading-relaxed text-secondary sm:text-base">
            不需要一次性配置所有功能。先从最贴近当下生活的一件小事记起，再按需展开。
          </p>
        </header>

        <ol className="space-y-4">
          {GUIDE_STEPS.map((item) => (
            <li
              key={item.step}
              className="sd-card-bright flex flex-col gap-3 p-6 sm:flex-row sm:items-start sm:gap-5"
            >
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-sm font-bold text-accent-strong tabular-nums">
                {item.step}
              </span>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-primary">
                  {item.title}
                </h2>
                <p className="text-sm leading-relaxed text-secondary">
                  {item.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <section className="sd-card-quiet flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-primary">
              准备好开启今天的第一条记录了吗？
            </h2>
            <p className="text-xs text-secondary">
              登录后即可在设置中随时切换 5 套主题、2 套手绘图标包并导出个人数据。
            </p>
          </div>
          <Link
            to={isAuthenticated ? '/today' : '/register'}
            className="inline-flex min-h-11 items-center rounded-xl bg-accent-strong px-5 text-sm font-semibold text-white hover:opacity-95"
          >
            {isAuthenticated ? '进入今日工作台' : '免费注册并进入'}
          </Link>
        </section>
      </div>
    </LandingLayout>
  )
}
