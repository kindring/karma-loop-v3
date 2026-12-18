# 任务交接单：标签拼音与检索词

## 任务状态

- [x] 已确认，可实现（用户于 2026-11-04 确认修订规格）

## 待确认问题

- 无

## 关联规则

- `design/data/record-tags.spec.md`：`RT-014` 至 `RT-020`、`TV-RT-016` 至 `TV-RT-019`

## 允许修改范围

- `design/data/record-tags.spec.md` 与本交接单
- `package.json`、`pnpm-lock.yaml`
- `src/types/domain.ts`
- `src/lib/recordTags.ts` 及其测试
- `src/stores/usePrototypeStore.ts` 及其测试
- `src/lib/tagManagement.ts`（仅为可选检索词的保存／保留所需）

## 验收场景

- 完成 `TV-RT-016` 至 `TV-RT-019`，现有汉字与英文名称检索继续可用。
- 记账、事件、习惯及标签管理共用检索函数；既有标签无需迁移。
- 检索词可由 Store 接口写入、更新后保留，并随 LocalStorage 和完整 JSON 备份保存。
- TypeScript、相关 ESLint、Vite 构建及关键测试通过。

## 实现前置检查

- [x] 存在对应任务文件。
- [x] 状态为“已确认，可实现”。
- [x] 待确认问题为空。
- [x] 已指定规则编号。
- [x] 已指定允许修改范围。
- [x] 已指定验收场景。

## 复杂度升级门

- 当前中文名称无法被拼音查询命中（`RT-019`）；仅增字段不能让旧标签自动支持拼音。通用拼音匹配需要语言字典，采用小型现成依赖；不引入新的应用架构层。

## 实现与检查

- `RT-019`：共用标签过滤函数先沿用原文字模糊匹配，再使用 `pinyin-match` 匹配无声调全拼与首字母；旧标签可直接检索。
- `RT-020`：`Tag.searchTerms` 为可选字段；Store 新增／更新接口可传，更新时省略则保留旧值。管理界面不增加录入项。
- 标签测试向量 14/14、事实测试向量 12/12、LocalStorage 往返、TypeScript、相关 ESLint 与 Vite 构建通过。生产脚本 gzip 由约 128 KB 增至约 149 KB。
