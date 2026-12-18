import { getActiveNativeServerOrigin } from './native/nativeTransport'
import { isNativeApp } from './native/platform'

export const CURRENT_APP_VERSION = '1.0.11'
export const CURRENT_APP_VERSION_CODE = 13

export interface ChangelogEntry {
  versionName: string
  versionCode: number
  date: string
  summary: string
  items: string[]
}

export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    versionName: '1.0.11',
    versionCode: 13,
    date: '2026-12-17',
    summary: '修复同项计时任务双端结算冲突与配置合并保留',
    items: [
      '修复同一计时习惯或计时事件在多端同时结束时，因结算记录时间戳微小差异触发冲突弹窗的问题，自动以服务端权威结算收敛。',
      '修复自动合并时遗漏消费基础 Karma、标签分组与消费大类配置的问题，消除无关配置差异提示。',
      '优化冲突 Diff 选择器中打卡时间、计时活动起止时间及数组配置项的可读摘要展示。',
    ],
  },
  {
    versionName: '1.0.10',
    versionCode: 12,
    date: '2026-12-16',
    summary: '多端同步稳定性优化与冲突自动收敛',
    items: [
      '新增写入 250ms 合并防抖，减少连续打卡与编辑产生的重复同步请求。',
      '优化跨设备计时器结束/删除触发 409 冲突时的自动合并收敛，减少误弹差异选择器。',
      '优化切回前台时的同步去重，避免与实时通道重复拉取。',
    ],
  },
  {
    versionName: '1.0.9',
    versionCode: 11,
    date: '2026-12-16',
    summary: '设置页新增意见反馈、公开官网改版与启动分包优化',
    items: [
      '设置页新增「意见反馈」入口，支持一键唤起系统邮箱反馈（预填版本与终端信息）及复制邮箱兜底；支持在管理端动态配置反馈邮箱。',
      '全新升级 Web 端公开产品官网、关于项目、使用指南与隐私数据说明页，并通过懒加载分包优化首屏加载速度。',
      'Android 原生端继续保持未登录精简欢迎与离线/云端双模式入口，优化原生壳加载与启动体验。',
    ],
  },
  {
    versionName: '1.0.8',
    versionCode: 10,
    date: '2026-12-16',
    summary: '多端实时同步、计时器暂停统计与局域网设备绑定',
    items: [
      '新增多端实时数据同步（SSE 失效通知 + 统一协调器 + Cursor 轻游标），跨设备打卡与结束计时自动收敛。',
      '新增服务端计时器单调状态机与墓碑防复活保护，杜绝旧设备覆盖已结束或已删除的计时记录。',
      '计时器新增暂停/继续功能，完整统计总耗时与中途暂停时长并支持服务端多端同步。',
      '计时习惯与打卡支持一天多次记录，达成后按钮自动切换为“再记录一次”；支持无名称快速计时并在结束时补写标题。',
      '设置页新增局域网设备发现与绑定（仅允许局域网内设备配对，如 Karma Hub 86 盒子）。',
      'Android 端新增应用内更新通告与设置页版本更新日志展示。',
    ],
  },
  {
    versionName: '1.0.7',
    versionCode: 9,
    date: '2026-12-10',
    summary: '差量同步优化、习惯周期与原生体验改进',
    items: [
      '优化增量差量同步与离线草稿恢复，提升大账单加载性能。',
      '完善计时习惯、计数习惯与 Karma Actions 统一动作协议。',
      '优化 Android 原生状态栏、安全令牌存储与数据备份恢复流程。',
    ],
  },
]

export function resolveApkDownloadUrl(downloadUrl: string): string {
  if (!downloadUrl) return ''
  if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl
  if (isNativeApp()) {
    const origin = getActiveNativeServerOrigin()
    if (origin) {
      return `${origin.replace(/\/+$/, '')}${downloadUrl.startsWith('/') ? '' : '/'}${downloadUrl}`
    }
  }
  return downloadUrl
}
