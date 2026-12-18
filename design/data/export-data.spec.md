# Data Spec: 数据导出规格与格式定义 (export-data.spec)

## 1. 规范目标
- **[数据规则]** 规范 Karma Loop 行为记录与全量备份的导出格式、字段映射、字符编码与安全触发机制。
- **[设计原则]** 纯函数处理格式化，与 UI 层解耦；确保生成的 CSV 在中文 Windows Excel、macOS Excel、WPS 等软件中直接双击无乱码。

---

## 2. 导出规则定义

### EX-001: CSV 报表格式与 Excel 兼容规则
1. **UTF-8 BOM**:
   - 文件内容起始处必须包含 UTF-8 BOM 字符 `\uFEFF`。
   - 目的：告知 Excel 使用 UTF-8 编码读取，防止中文字符变为乱码。
2. **表头定义 (Header)**:
   ```csv
   发生时间,行为类型,名称或分类,金额(元),关联标签,Karma变动,备注,记录ID
   ```
3. **字段映射**:
   - **发生时间**: 转换为本地友好格式 `YYYY-MM-DD HH:mm:ss`。
   - **行为类型**:
     - `transaction` -> `消费支出`
     - `event` -> `生活事件`
     - `check-in` -> `习惯打卡`
   - **名称或分类**:
     - 消费输出 `category`（如 `餐饮`）
     - 事件输出 `title`（如 `健身打卡`）
     - 打卡输出对应习惯名称（如 `喝水`）
   - **金额(元)**:
     - 消费输出保留两位小数的金额数值（如 `28.50`）
     - 事件与打卡输出 `-`
   - **关联标签**: 标签名称以空格分隔（如 `健康 专注`），若无标签输出 `-`
   - **Karma变动**: 带正负号整数或 0（如 `+5`、`-10`、`0`）
   - **备注**: 原始备注文本；若为空输出 `-`
   - **记录ID**: 对应实体的原始 ID（如 `runtime-transaction-xxx`）
4. **CSV 字符转义规则**:
   - 任何字段值若包含 `,`（半角逗号）、`"`（双引号）、`\n`（换行）或 `\r`（回车），必须使用双引号包裹整字段。
   - 字段内的英文双引号 `"` 必须替换为两个连续双引号 `""`。

---

### EX-002: 全量 JSON 备份结构规范
备份中的 `version` 保留现有格式含义；`schemaVersion` 表示 `data` 的持久化结构版本，按 `data-version.spec.md` 升级。
全量备份用于保存系统完整状态，JSON Schema 规范如下：
```json
{
  "version": "1.0",
  "schemaVersion": 1,
  "appName": "karma-loop",
  "exportedAt": "2026-10-26T21:00:00.000Z",
  "summary": {
    "habitPlansCount": 2,
    "totalHabitsCount": 5,
    "checkInsCount": 12,
    "transactionsCount": 8,
    "eventRecordsCount": 6,
    "karmaEntriesCount": 26,
    "tagsCount": 9
  },
  "data": {
    "habitPlans": [],
    "activePlanId": "",
    "checkIns": [],
    "transactions": [],
    "eventRecords": [],
    "karmaEntries": [],
    "tags": []
  }
}
```

---

### EX-003: 纯函数契约与接口设计
纯函数位于 `src/lib/exportData.ts`：

```typescript
export interface ExportSummary {
  habitPlansCount: number
  totalHabitsCount: number
  checkInsCount: number
  transactionsCount: number
  eventRecordsCount: number
  karmaEntriesCount: number
  tagsCount: number
}

export interface FullBackupPayload {
  version: string
  schemaVersion: number
  appName: string
  exportedAt: string
  summary: ExportSummary
  data: PersistentData
}

/**
 * 将统一记录条目格式化为带 UTF-8 BOM 的 CSV 文本
 */
export function formatRecordsToCsv(
  records: ExtendedTimelineItem[],
  tags: Tag[],
): string

/**
 * 将系统全量持久化数据格式化为标准 JSON 字符串
 */
export function formatFullBackupToJson(
  data: PersistentData,
  now?: Date,
): string

/**
 * 生成规范化的导出文件名
 * @example generateExportFilename('karma-loop-records', 'csv', now) => 'karma-loop-records-20261026-210000.csv'
 */
export function generateExportFilename(
  prefix: string,
  extension: 'csv' | 'json',
  date?: Date,
): string

/**
 * 触发浏览器 Blob 文件下载
 */
export function downloadBlobFile(
  content: string,
  filename: string,
  mimeType: string,
): void
```

---

### EX-004: 文件命名规范
- 格式：`{prefix}-{YYYYMMDD}-{HHmmss}.{extension}`
- 时间以本地时间为准（补零 2 位）。
- 记录导出：`karma-loop-records-20261026-210000.csv`（或 `.json`）
- 全量备份：`karma-loop-backup-20261026-210000.json`

---

### EX-005: 页面入口与交互规则
1. **记录页入口 (`/records`)**:
   - 在 `RecordsHeader` 的操作按钮区（“记一笔”与“记录事件”右侧）新增“导出”按钮。
   - 点击后呼出轻量导出对话框 `RecordExportModal`。
   - 用户可选择：
     - **CSV 表格报表**（推荐：用于 Excel / 飞书表格 / WPS 分析）
     - **JSON 数据记录**（用于结构化归档）
   - 点击“确认下载”，自动生成文件并触发下载，同时展示操作成功的 Toast 通知。
2. **设置页入口 (`/settings`)**:
   - 在设置页提供【数据与备份】核心卡片，包含：
     - **本地数据概况**（展示当前记录数、习惯数、标签数、总 Karma 资产）
     - **导出全量备份 (JSON)**：一键下载系统完整数据快照
     - **导出行为明细 (CSV)**：一键下载包含消费、事件、打卡的 Excel 报表
   - 点击对应按钮立即触发下载并提示已保存至本地。

---

## 3. 验收场景
- `AC-EXP-001` 生成的 CSV 字符串以 `\uFEFF` 开头。
- `AC-EXP-002` CSV 中包含 `,`、`"` 或 `\n` 的字段能被正确引号包裹并转义。
- `AC-EXP-003` 习惯打卡、消费支出、生活事件均能正确映射到 CSV 表头各列。
- `AC-EXP-004` 全量 JSON 备份包含 `version`、`exportedAt`、`summary` 与完整的 `data` 节点。
- `AC-EXP-005` 记录页与设置页入口能够正常唤起导出并生成对应文件名称。
