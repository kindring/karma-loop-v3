import { useState } from 'react'
import {
  DatabaseIcon,
  DownloadIcon,
  FileTextIcon,
} from '../../../components/icons'
import {
  downloadBlobFile,
  formatFullBackupToJson,
  formatRecordsToCsv,
  generateExportFilename,
  type ExportRecordItem,
} from '../../../lib/exportData'
import type { PersistentData } from '../../../lib/storage'
import type { Tag } from '../../../types/domain'

interface SettingsBackupCardProps {
  persistentData: PersistentData
  exportRecords: ExportRecordItem[]
  tags: Tag[]
}

export function SettingsBackupCard({
  persistentData,
  exportRecords,
  tags,
}: SettingsBackupCardProps) {
  const [feedback, setFeedback] = useState<string | null>(null)

  const handleExportJson = () => {
    const jsonContent = formatFullBackupToJson(persistentData)
    const filename = generateExportFilename('karma-loop-backup', 'json')
    downloadBlobFile(jsonContent, filename, 'application/json;charset=utf-8;')
    setFeedback(`全量备份已导出：${filename}`)
    setTimeout(() => setFeedback(null), 3500)
  }

  const handleExportCsv = () => {
    const csvContent = formatRecordsToCsv(exportRecords, tags)
    const filename = generateExportFilename('karma-loop-records', 'csv')
    downloadBlobFile(csvContent, filename, 'text/csv;charset=utf-8;')
    setFeedback(`行为明细已导出（含 ${exportRecords.length} 条记录）：${filename}`)
    setTimeout(() => setFeedback(null), 3500)
  }

  return (
    <section className="sd-card-bright space-y-4 p-5">
      <div className="flex items-center justify-between border-b border-soft pb-3">
        <div>
          <h2 className="text-sm font-bold text-primary">数据安全与导出</h2>
          <p className="text-xs text-secondary">
            随时将数据导出到本地设备，数据自主掌控，免受平台绑定
          </p>
        </div>
      </div>

      {feedback ? (
        <div className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 animate-in fade-in duration-200">
          ✓ {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* 全量 JSON 备份 */}
        <div className="flex flex-col justify-between rounded-xl border border-soft/80 bg-subtle/30 p-4 space-y-3 transition-all hover:border-accent/30 hover:bg-subtle/60">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                <DatabaseIcon className="size-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-primary">
                  全量数据备份 (JSON)
                </h3>
                <span className="text-[10px] text-muted">系统完整快照</span>
              </div>
            </div>
            <p className="text-xs text-secondary leading-relaxed">
              将全部习惯计划、标签、历史消费、日常事件与 Karma
              流水导出为标准化 JSON 备份文件，便于本地安全归档。
            </p>
          </div>

          <div className="pt-2 border-t border-soft/60">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-accent-strong cursor-pointer active:scale-95"
            >
              <DownloadIcon className="size-3.5" />
              <span>导出全量备份 (JSON)</span>
            </button>
          </div>
        </div>

        {/* 行为明细 CSV 报表 */}
        <div className="flex flex-col justify-between rounded-xl border border-soft/80 bg-subtle/30 p-4 space-y-3 transition-all hover:border-accent/30 hover:bg-subtle/60">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <FileTextIcon className="size-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-primary">
                  行为明细报表 (CSV)
                </h3>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                  内置 UTF-8 BOM · Excel 直接打开
                </span>
              </div>
            </div>
            <p className="text-xs text-secondary leading-relaxed">
              将全部消费、事件与习惯打卡按时间序列输出为 CSV
              电子表格，包含金额、标签与 Karma 变动，适合在 Excel / WPS 中分析。
            </p>
          </div>

          <div className="pt-2 border-t border-soft/60">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-soft bg-card px-3.5 py-2 text-xs font-semibold text-primary shadow-xs transition-all hover:bg-subtle hover:text-accent cursor-pointer active:scale-95"
            >
              <DownloadIcon className="size-3.5" />
              <span>导出行为报表 (CSV)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
