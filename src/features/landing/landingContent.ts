export interface PhilosophyPillar {
  title: string
  description: string
  iconSrc: string
}

export interface ScenarioCapability {
  name: string
  summary: string
  iconSrc: string
}

export interface FeatureScenario {
  id: string
  indexLabel: string
  title: string
  subtitle: string
  screenshotSrc: string
  screenshotAlt: string
  screenshotCaption: string
  capabilities: ScenarioCapability[]
}

export interface DayMoment {
  time: string
  phase: string
  title: string
  description: string
  iconSrc: string
}

export interface GrowthShowcaseItem {
  id: 'timeline' | 'weekly' | 'habits'
  label: string
  title: string
  description: string
  screenshotSrc: string
  screenshotAlt: string
}

export const PHILOSOPHY_PILLARS: PhilosophyPillar[] = [
  {
    title: '长期成长，跟随自己的节奏',
    description:
      '支持按日、按周、按月与自定义周期安排习惯与计划，允许补记、调整与停歇，让兴趣与持续投入自然生长，而不是被打卡焦虑推着走。',
    iconSrc: '/art-packs/c2-soft-pencil/assets/growth-generic-s5.svg',
  },
  {
    title: '认真记录，看见日常的价值',
    description:
      '一次专注投入、一页阅读笔记、一笔日常花销或一段散步时光，都可以被温和地留存下来，并通过你自定义的 Karma 标签形成正向回响。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-sprout-seed.webp',
  },
  {
    title: '生活觉察，把零散片段收成秩序',
    description:
      '愿景、习惯、计时、生活记录与记账原本就属于同一段生活。把它们收进同一条时间线，帮助你更平静地认识自己。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-tea-cup.webp',
  },
]

export const FEATURE_SCENARIOS: FeatureScenario[] = [
  {
    id: 'order',
    indexLabel: '01 · 建立生活秩序',
    title: '愿景、计划、习惯与时间，放在同一张桌面',
    subtitle:
      '先想清楚在意什么，再把它拆成温和可持续的日常动作与专注时光。',
    screenshotSrc: '/landing/preview-habits-visions.webp',
    screenshotAlt: 'Karma Loop 习惯计划、习惯日历与长期愿景界面',
    screenshotCaption: '习惯周期、进度圆环与长期愿景在同一视图协同呈现',
    capabilities: [
      {
        name: '愿景与计划',
        summary:
          '写下跨周或跨月的长期愿景，拆解阶段目标并在今日工作台随时推进，让日常投入始终对齐真正关心的方向。',
        iconSrc: '/art-packs/c2-soft-pencil/assets/growth-generic-s6.svg',
      },
      {
        name: '习惯养成',
        summary:
          '支持按日、周、月及自定义周期的独立习惯与习惯计划，提供计数与计时双模式、进度圆环、补记与全局日历。',
        iconSrc: '/art-packs/c2-soft-pencil/assets/habit-hydration-s6.svg',
      },
      {
        name: '时间管理',
        summary:
          '一键开启关联习惯或无标题专注计时，支持中途暂停与继续，准确记录总耗时与暂停时长，结束自动沉淀进时间线。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-tomato-timer.webp',
      },
    ],
  },
  {
    id: 'record',
    indexLabel: '02 · 记录真实生活',
    title: '少输入、少选择，把生活原原本本留下来',
    subtitle:
      '不强迫填写冗长表单，在事情发生的当下轻轻记下一笔，事后按时间线从容回看。',
    screenshotSrc: '/landing/preview-timeline.webp',
    screenshotAlt: 'Karma Loop 全量生活时间线与记录详情界面',
    screenshotCaption: '打卡、计时、记账与生活事件按时间顺序自然汇聚',
    capabilities: [
      {
        name: '生活记录',
        summary:
          '随手记下阅读、运动、灵感或生活片段，自由搭配自定义标签与备注，并支持票据风详情卡回看。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-journal-heart.webp',
      },
      {
        name: '个人记账',
        summary:
          '输入合法金额即可保存，分类、子分类、标签与备注保持独立；支持周期账单统计与常用快捷项。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-receipt-book.webp',
      },
      {
        name: '生活时间线',
        summary:
          '把每日习惯、专注计时、日常消费与生活事件收拢为完整轨迹，支持按类型与时间段筛选回顾。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-notebook-pen.webp',
      },
    ],
  },
  {
    id: 'growth',
    indexLabel: '03 · 在实践中成长',
    title: '温和的正向回馈，陪你看见长期变化',
    subtitle:
      '用自定义的激励闭环与周期复盘，把每一次微小投入连接成看得见的成长。',
    screenshotSrc: '/landing/preview-weekly-report.webp',
    screenshotAlt: 'Karma Loop 生活周报与周期回顾界面',
    screenshotCaption: '每周自动聚合行动轨迹与消费结构，支持手写复盘与 Prompt 导出',
    capabilities: [
      {
        name: 'Karma 积分',
        summary:
          '由你为习惯和自定义标签设定 Karma 点数，让正向行动与有意识的选择留下温和的反馈，分类本身不做评判性计分。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-sprout-seed.webp',
      },
      {
        name: '心愿商城',
        summary:
          '把日常积累的 Karma 留给自己喜欢的小心愿——一杯手冲、一场展览或一个悠闲的下午，让投入与愉悦自然相连。',
        iconSrc: '/karma-assets/bouquet.svg',
      },
      {
        name: '周期回顾',
        summary:
          '自动整理每周的习惯进展、专注时长、消费分布与生活记录，可写下周度小结，也可一键导出结构化复盘 Prompt。',
        iconSrc: '/art-packs/c2-minimal-doodle/assets/life-book-open.webp',
      },
    ],
  },
]

export const DAY_TIMELINE: DayMoment[] = [
  {
    time: '07:30',
    phase: '晨间习惯',
    title: '轻点开启今天',
    description:
      '喝完一杯温水、拉开窗帘，在今日看板轻点记录，进度圆环向前迈出一小步。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-water-glass.webp',
  },
  {
    time: '09:30',
    phase: '专注计时',
    title: '投入一段不被打扰的时光',
    description:
      '开启工作或学习计时；临时被打断时轻轻暂停，回到桌前继续累计专注时长。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-laptop-desk.webp',
  },
  {
    time: '12:20',
    phase: '日常消费',
    title: '顺手记下一笔午饭',
    description:
      '输入金额即可保存，按需选一个分类或常用标签，不打断用餐与休息。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-lunch-box.webp',
  },
  {
    time: '19:00',
    phase: '阅读与运动',
    title: '把时间留给热爱的事',
    description:
      '晚饭后跑一会儿步或翻开想读的书，记下一条生活片段并更新长期愿景进度。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-book-open.webp',
  },
  {
    time: '22:15',
    phase: '晚间记录',
    title: '平静收束这一天',
    description:
      '睡前翻一眼今日时间线，补记漏掉的行动或写两句感受，安心进入休息。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-lamp-warm.webp',
  },
  {
    time: '周日晚',
    phase: '周期回顾',
    title: '看见一周的真实轨迹',
    description:
      '打开生活周报，回顾这一周把时间和心力放在了哪里，在心愿商城兑现一个小心愿。',
    iconSrc: '/art-packs/c2-minimal-doodle/assets/life-tea-cup.webp',
  },
]

export const GROWTH_SHOWCASE_ITEMS: GrowthShowcaseItem[] = [
  {
    id: 'timeline',
    label: '全量生活时间线',
    title: '把散落的一天，连成安静清晰的脉络',
    description:
      '习惯打卡、专注计时、日常消费与生活事件按时间顺序收拢在同一条轴线上，支持按类型、标签与周期筛选回看。',
    screenshotSrc: '/landing/preview-timeline.webp',
    screenshotAlt: 'Karma Loop 全量生活时间线真实界面',
  },
  {
    id: 'weekly',
    label: '周度生活报告',
    title: '每周停下来，温和地认识自己',
    description:
      '自动汇总一周的行动记录、专注时长与支出分布，支持记录当周反思，并可一键导出结构化复盘提示词供进一步整理。',
    screenshotSrc: '/landing/preview-weekly-report.webp',
    screenshotAlt: 'Karma Loop 周度生活报告真实界面',
  },
  {
    id: 'habits',
    label: '习惯日历与愿景进展',
    title: '看见长期积累，而不是纠结单日得失',
    description:
      '跨月习惯日历与长期愿景进度卡片帮助你观察真实的生活节律，知道自己在哪些事情上持续投入。',
    screenshotSrc: '/landing/preview-habits-visions.webp',
    screenshotAlt: 'Karma Loop 习惯日历与长期愿景进展真实界面',
  },
]

export const PERSONAL_DATA_PILLARS = [
  {
    title: '独立账号隔离',
    description:
      '每个账号拥有独立的数据空间，支持邮箱验证码注册与密码重置；个人记录仅在登录后可见，不会暴露于任何公开页面。',
  },
  {
    title: '本地缓存与云端差量同步',
    description:
      '本地缓存优先启动，断网时仍可继续记录；恢复联网后自动进行增量差量同步，发生并发改动时提供可视化对比与选择。',
  },
  {
    title: '标准 JSON 与 CSV 导出',
    description:
      '随时可将全部习惯计划、记录与流水导出为标准 JSON 全量备份或 CSV 行为明细，数据始终掌握在自己手中。',
  },
  {
    title: '服务端增量备份机制',
    description:
      '服务端内置定时增量快照与恢复前自动保护点，降低误操作带来不可逆损失的风险。',
  },
] as const

export const ROADMAP_ITEMS = [
  {
    status: '开发中',
    tone: 'dev' as const,
    label: 'Karma Hub 局域网桌面硬件联动（设置页已内置配对入口，硬件与联动持续打磨中）',
  },
  {
    status: '持续完善中',
    tone: 'dev' as const,
    label: '多端实时同步体验（前台 SSE 失效通知与差量收敛已在当前版本启用，持续优化弱网并发）',
  },
  {
    status: '规划中',
    tone: 'plan' as const,
    label: 'InkTree 灵感联动 · Excel 账单批量导入',
  },
] as const
