import { useState } from 'react'
import {
  CloseIcon,
  DownloadIcon,
  FileTextIcon,
} from '../../../components/icons'
import {
  downloadBlobFile,
  formatRecordsToCsv,
  generateExportFilename,
  type ExportRecordItem,
} from '../../../lib/exportData'
import type { Tag } from '../../../types/domain'

interface RecordExportModalProps {
  isOpen: boolean
  onClose: () => void
  filteredRecords: ExportRecordItem[]
  allRecords: ExportRecordItem[]
  tags: Tag[]
  isFiltered: boolean
}

export function RecordExportModal({
  isOpen,
  onClose,
  filteredRecords,
  allRecords,
  tags,
  isFiltered,
}: RecordExportModalProps) {
  const [scope, setScope] = useState<'filtered' | 'all'>(
    isFiltered ? 'filtered' : 'all',
  )
  const [format, setFormat] = useState<'csv' | 'json'>('csv')
  const [exportedTip, setExportedTip] = useState('')

  if (!isOpen) return null

  const targetRecords = scope === 'filtered' ? filteredRecords : allRecords

  const handleExport = () => {
    if (targetRecords.length === 0) {
      setExportedTip('所选范围内暂无记录可导出')
      return
    }

    if (format === 'csv') {
      const csvContent = formatRecordsToCsv(targetRecords, tags)
      const filename = generateExportFilename('karma-loop-records', 'csv')
      downloadBlobFile(csvContent, filename, 'text/csv;charset=utf-8;')
      setExportedTip(`已成功导出 ${targetRecords.length} 条记录至 ${filename}`)
    } else {
      const jsonContent = JSON.stringify(targetRecords, null, 2)
      const filename = generateExportFilename('karma-loop-records', 'json')
      downloadBlobFile(jsonContent, filename, 'application/json;charset=utf-8;')
      setExportedTip(`已成功导出 ${targetRecords.length} 条记录至 ${filename}`)
    }

    setTimeout(() => {
      onClose()
      setExportedTip('')
    }, 1200)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-2xl border border-soft bg-card p-6 shadow-xl space-y-5">
        {/* 头部标题与关闭 */}
        <div className="flex items-center justify-between border-b border-soft pb-3">
          <div className="flex items-center gap-2 text-primary">
            <DownloadIcon className="size-5 text-accent" />
            <h3 className="text-base font-bold">导出行为记录</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-primary transition-colors cursor-pointer"
          >
            <CloseIcon className="size-4" />
          </button>
        </div>

        {/* 提示信息 */}
        {exportedTip ? (
          <div className="rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {exportedTip}
          </div>
        ) : null}

        {/* 导出范围选择 */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-secondary uppercase">
            导出范围
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={
                !isFiltered && filteredRecords.length === allRecords.length
              }
              onClick={() => setScope('filtered')}
              className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                scope === 'filtered'
                  ? 'border-accent bg-accent/5 text-primary shadow-xs'
                  : 'border-soft bg-subtle/50 text-secondary hover:bg-subtle'
              }`}
            >
              <div className="text-xs font-semibold text-primary">
                当前筛选视图
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                共 {filteredRecords.length} 条记录
              </div>
            </button>

            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                scope === 'all'
                  ? 'border-accent bg-accent/5 text-primary shadow-xs'
                  : 'border-soft bg-subtle/50 text-secondary hover:bg-subtle'
              }`}
            >
              <div className="text-xs font-semibold text-primary">
                全部历史记录
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                共 {allRecords.length} 条记录
              </div>
            </button>
          </div>
        </div>

        {/* 导出格式选择 */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-secondary uppercase">
            文件格式
          </label>
          <div className="space-y-2">
            <label
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
                format === 'csv'
                  ? 'border-accent bg-accent/5 shadow-xs'
                  : 'border-soft bg-subtle/40 hover:bg-subtle'
              }`}
            >
              <input
                type="radio"
                name="export-format"
                value="csv"
                checked={format === 'csv'}
                onChange={() => setFormat('csv')}
                className="mt-0.5 text-accent focus:ring-accent"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <FileTextIcon className="size-3.5 text-accent" />
                  <span>CSV 表格报表（推荐）</span>
                  <span className="rounded bg-accent-soft px-1.5 py-0.2 text-[10px] text-accent font-medium">
                    Excel 兼容
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-secondary">
                  内置 UTF-8 BOM，在 Windows / Mac Excel 及 WPS 中双击不乱码。
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all ${
                format === 'json'
                  ? 'border-accent bg-accent/5 shadow-xs'
                  : 'border-soft bg-subtle/40 hover:bg-subtle'
              }`}
            >
              <input
                type="radio"
                name="export-format"
                value="json"
                checked={format === 'json'}
                onChange={() => setFormat('json')}
                className="mt-0.5 text-accent focus:ring-accent"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-primary">
                  JSON 结构化数据
                </div>
                <p className="mt-0.5 text-[11px] text-secondary">
                  标准化纯文本记录，方便作为数据归档或二次程序分析。
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-soft">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary transition-colors cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-accent-strong transition-all cursor-pointer active:scale-95"
          >
            <DownloadIcon className="size-3.5" />
            <span>确认导出</span>
          </button>
        </div>
      </div>
    </div>
  )
}
