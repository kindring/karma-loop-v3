# 任务交接单: task-137 家庭 / 组队挑战与周期激励体系 (v1)

- **状态**：已暂停（已由 [task-138-companion-growth-v1.md](file:///e:/0Project/item/karma-loop-v3/design/tasks/task-138-companion-growth-v1.md)「同行成长体系」取代）
- **关联文档**：
  - [family-challenge.intent.md](file:///e:/0Project/item/karma-loop-v3/design/features/family-challenge.intent.md)
  - [family-challenge.spec.md](file:///e:/0Project/item/karma-loop-v3/design/features/family-challenge.spec.md)
- **规则编号**：`FCH-001` ~ `FCH-012`
- **验收场景**：`AC-FCH-01` ~ `AC-FCH-07`

## 分阶段实施建议（最小充分、可独立验收）

### 阶段 1：核心纯函数结算引擎 + 服务端数据表与 API
- **允许修改范围**：
  - 新增 `shared/challenge-engine.mjs`（纯函数周期计算、假条、冻结、连胜阶梯、超额冷却结算）
  - 新增 `server/challenge-service.mjs` 与 `server/routes/challenges.mjs`
  - 修改 `server/db.mjs`（新增 4 张 `challenge_*` 表）与 `server/index.mjs`（注册路由）
  - 新增 `server/challenge.test.mjs`（覆盖 `AC-FCH-01` ~ `AC-FCH-07` 全部边界）
- **部署注意**：因 `server/db.mjs` 新增数据表（`dbSchemaHash` 变化），上线云端与 NAS Staging 时需构建新版 Docker 镜像并先自动备份 SQLite，不能走热切换补丁。

### 阶段 2：前端「小组挑战」页面与今日打卡联动
- **允许修改范围**：
  - 新增 `src/lib/challengeApi.ts`
  - 新增 `src/features/challenges/`（小组列表、创建/加入弹窗、小组详情与成员进度板、本周期激励明细卡片、假条/冻结操作、结算流水）
  - 修改导航入口（在「习惯」页增加「家庭 / 挑战小组」入口或在底部/顶部切页接入，不破坏现有极简记账界面）
  - 结算后自动刷新前端 Karma 余额与同步版本

## 待确认问题（确认后即可进入阶段 1 编码）

1. **首周期基础基金规则确认**：规格中按你的描述设为“第 1 个活跃周期不发放基础基金，第 2 个活跃周期起发放”。请确认：**如果第 2 个周期未达标（也没用假条）**，第 2 周期的基础基金依然正常发放（因为基础基金是“无条件发放，温和兜底不倒扣”），只清零持续激励金连胜，对吗？
2. **冻结与请假审批**：在亲子/家庭场景下，成员（如孩子）点击“申请冻结”或“使用假条”时，第一版是 **直接生效**（低门槛），还是需要 **家长（`manager`）点一次同意**？
3. **前端入口位置**：小组挑战入口你更希望放在 **「习惯」页顶部 Tab（如：全部习惯 / 家庭挑战）**，还是放在 **底部导航栏新增独立 Tab**？
