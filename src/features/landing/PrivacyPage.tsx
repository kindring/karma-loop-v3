import { Link } from 'react-router-dom'
import { APP_LEGAL_INFO } from '../../lib/legalInfo'
import { LandingLayout } from './LandingLayout'

const PRIVACY_SECTIONS = [
  {
    title: '1. 账号与数据隔离',
    body: '注册与登录仅收集必要的邮箱地址与密码（密码在服务端经单向哈希处理后存储），并通过邮箱验证码完成注册校验与密码重置。每个账号拥有独立的数据空间，你的习惯、计时、消费、事件、愿景与周报记录仅在登录对应账号后可见，不会出现在任何公开页面。',
  },
  {
    title: '2. 本地缓存与离线存储',
    body: 'Web 端会在浏览器本地缓存当前账号的同步快照以实现快速启动与断网续记，并仅保留非敏感的会话状态提示用于优化首页跳转体验；退出登录时会自动清除本地账号状态。Android 客户端支持纯本机离线模式，数据保存在应用私有目录快照中，云端会话令牌保存在系统安全存储（Android Keystore）。',
  },
  {
    title: '3. 云端同步与冲突处理',
    body: '云端账号通过 HTTPS 与服务端通信，采用基于版本号的增量差量同步与前台实时失效通知。当多台设备同时修改数据时，系统会保留双方基线并在发生冲突时提供可视化对比，由你决定保留哪一侧结果。我们目前未实现端到端加密或零知识架构，因此不会对此作出未经实现的承诺。',
  },
  {
    title: '4. 数据备份与导入导出',
    body: '你可以随时在「设置 → 数据与安全」中将全部数据导出为标准 JSON 全量备份文件，或将行为明细导出为 UTF-8 CSV 表格，方便本地归档或迁移。服务端同时具备定时增量快照与恢复前自动保护点机制，以降低误操作导致的数据风险。',
  },
  {
    title: '5. 数据删除与联系说明',
    body: `你可以随时在应用内编辑或删除单条习惯、打卡、计时、记账与生活事件记录。如需协助处理账号注销、全量数据清除或隐私相关咨询，请通过服务域名（${APP_LEGAL_INFO.domain}）所属站点管理者联系渠道提交请求，我们会在核验账号归属后及时处理。`,
  },
] as const

export function PrivacyPage() {
  return (
    <LandingLayout>
      <div className="mx-auto max-w-4xl space-y-8 px-5 py-12 sm:px-7 sm:py-16">
        <header className="space-y-3">
          <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-strong">
            隐私与数据说明
          </span>
          <h1 className="sd-editorial-heading text-3xl font-bold text-primary sm:text-4xl">
            你的数据如何被保存与使用
          </h1>
          <p className="text-sm leading-relaxed text-secondary sm:text-base">
            本说明严格依据 {APP_LEGAL_INFO.appEnName}（{APP_LEGAL_INFO.appName}
            ）当前实际实现撰写，力求清晰、诚实、无多余术语。
          </p>
        </header>

        <div className="space-y-4">
          {PRIVACY_SECTIONS.map((section) => (
            <section
              key={section.title}
              className="sd-card-bright space-y-2 p-6"
            >
              <h2 className="text-base font-bold text-primary">
                {section.title}
              </h2>
              <p className="text-sm leading-relaxed text-secondary">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-muted">
          <span>
            服务主体与备案：{APP_LEGAL_INFO.appName} · {APP_LEGAL_INFO.icpWebNumber}
          </span>
          <Link
            to="/about"
            className="font-medium text-accent-strong underline decoration-soft underline-offset-4 hover:text-accent"
          >
            查看关于项目与版本记录 →
          </Link>
        </div>
      </div>
    </LandingLayout>
  )
}
