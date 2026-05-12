# AI 数据分析 Agent 工作台

基于 **Vue 3 + TypeScript** 实现的本地 CSV/Excel 数据分析 Agent。用户用自然语言提出分析目标，Agent 基于字段摘要和当前透视结果生成结构化 actions，前端工具层校验配置并调用 Web Worker 执行真实聚合计算，再把 observation 回传给 Agent 生成结论报告。

项目保留了“数据导入 -> 透视配置 -> Worker 计算 -> 表格/图表展示 -> 导出/缓存”的前端透视分析闭环，并在此基础上增加了 Agent 的“目标理解 -> 计划生成 -> 工具调用 -> 结果观察 -> 报告输出”闭环。

## 项目定位

这是一个面向本地表格数据的 AI 数据分析 Agent，重点体现：

- 前端编排型 Agent：后端只返回 JSON actions，真实工具调用由浏览器侧执行。
- 工具调用闭环：Agent 能自动生成透视配置、执行 Worker 聚合、读取结果摘要并生成报告。
- 失败恢复：字段不存在或配置非法时不会污染当前透视配置，失败 observation 会回传后端重新规划。
- 多轮上下文：支持“继续分析利润”“换成按渠道看”等连续分析请求。
- 权限边界：Agent 只允许读取摘要、校验配置、执行透视、读取结果和生成报告；导出、清空缓存、删除模板等操作仍由用户确认。
- 复杂前端状态编排：数据集、字段、透视配置、模板、缓存和结果视图的串联。
- 计算与 UI 解耦：透视引擎保持纯函数形态，UI 层只负责配置和展示。
- Web Worker 计算隔离：将分组、筛选、聚合、排序等重计算放到 Worker，降低主线程阻塞。
- 大结果集展示优化：结果表使用基础行虚拟滚动控制 DOM 数量。
- 本地持久化：使用 IndexedDB 保存最近数据集、配置和模板，并用 localStorage 兜底。
- 分析结果输出：支持 CSV/Excel 导出和图表 PNG 导出。

## 项目边界

为了避免让项目标题把能力边界抬得过高，当前版本明确不包含：

- 单元格自由编辑。
- 公式系统。
- 多 Sheet 工作簿管理。
- 撤销/重做。
- 多人协作。
- 权限、分享和服务端数据集管理。

当前项目更准确的描述是“AI 数据分析 Agent 工作台”，而不是完整电子表格产品。

## 功能概览

### 数据导入

- 支持导入 CSV 文件。
- 支持导入 Excel `.xlsx / .xls` 文件。
- 自动读取首个工作表。
- 自动过滤空行。
- 统一处理空表头与重复表头。

### 字段建模

- 自动推断字段类型：`string / number / date / boolean`。
- 统一归一化空值。
- 对前导 0、长数字字符串、编号、手机号、id、code 等字段做保守处理，避免误转数字。

### 透视配置

支持基础透视分析配置：

- Rows
- Columns
- Values
- Filters
- Sort

支持聚合函数：

- `sum`
- `count`
- `avg`
- `min`
- `max`

### 结果展示

- 渲染透视矩阵结果。
- 展示行头、列头、行总计、列总计、总计行。
- 支持基础条件格式：
  - 热力色
  - Top N 高亮
  - 阈值高亮
- 使用行虚拟滚动减少大结果集下的 DOM 压力。

### 图表联动

支持基于透视结果生成图表：

- 柱状图
- 折线图
- 饼图

当前图表主要用于展示首个指标的前 30 条结果，并支持导出 PNG。

### 本地缓存与模板

- 使用 IndexedDB 保存最近一次数据集。
- 保存最近一次透视配置。
- 支持保存、应用、删除、重命名模板。
- IndexedDB 不可用时使用 localStorage 做小数据兜底。

### 导出

- 原始数据 CSV
- 原始数据 Excel
- 透视结果 CSV
- 透视结果 Excel
- 图表 PNG

### AI Agent

- 支持自然语言发起分析任务。
- 构建字段摘要、样例数据、当前配置和透视结果摘要作为 Agent 上下文。
- 后端 `/api/agent/chat` 返回结构化 actions，兼容本地 fallback 和 LLM 模式。
- 前端工具执行器支持 `inspectDataset`、`suggestPivotConfig`、`runPivot`、`readPivotResult`、`generateReport`。
- `runPivot` 会先校验字段和聚合配置，再应用配置并等待 Worker 计算结果。
- action 失败后自动回传 observation 并重规划一次。
- 面板展示任务状态、步骤时间线、工具参数、执行结果、失败原因和 Markdown 报告。

## 技术栈

- Vue 3
- TypeScript
- Vite
- Element Plus
- Web Worker
- Dexie / IndexedDB
- Vitest
- Playwright
- ECharts
- SheetJS `xlsx`

## 快速开始

### 安装依赖

```bash
npm install
```

### 启动开发环境

```bash
npm run dev
```

默认监听 `127.0.0.1`，具体地址以终端输出为准。

### 启动 Agent 服务

```bash
npm run agent
```

默认监听 `http://127.0.0.1:8787`。如果没有配置 `OPENAI_API_KEY`，会使用本地 fallback 模式，适合开发和 E2E 测试；配置密钥后会调用 LLM 生成计划和报告。

### 代码检查

```bash
npm run lint
```

### 单元测试

```bash
npm test
```

### E2E 测试

Playwright 首次运行前需要安装浏览器：

```bash
npx playwright install
npm run test:e2e
```

如果 `npm run test:e2e` 提示浏览器可执行文件不存在，先执行 `npx playwright install`。

### 生产构建

```bash
npm run build
```

## 推荐验收命令

新环境建议按下面顺序验证：

```bash
npm install
npx playwright install
npm run lint
npm test
npm run build
npm run test:e2e
```

## 项目结构

```text
src/
  agent/                  # Agent 上下文、工具执行器、配置校验、API 调用
  components/pivot/       # 字段面板、配置区、结果表、图表、性能面板
  components/agent/       # Agent 对话面板、任务步骤、报告展示
  composables/            # 业务状态与 Worker 调用封装
  db/                     # IndexedDB / localStorage 缓存
  pages/                  # 页面编排
  types/                  # 核心类型定义
  utils/                  # CSV、Excel、字段处理、透视引擎、导出、压测数据
  workers/                # pivot.worker.ts

server/                   # 本地 Agent API 服务，负责 LLM/fallback 规划和报告生成
tests/e2e/                # Playwright 端到端测试
```

## 核心数据流

```text
CSV / Excel
  -> parseCsv / parseSpreadsheetFile
  -> normalizeHeaders / normalizeCellValue / inferFields
  -> DataRow[] + FieldMeta[]
  -> PivotConfig
  -> Web Worker computePivot
  -> PivotMatrixResult
  -> Table / Chart / Export / Performance Panel
```

Agent 闭环：

```text
用户自然语言目标
  -> buildAgentContext 生成字段摘要、样例数据、当前配置、透视结果摘要
  -> server/index.mjs 返回计划和 actions
  -> agentToolExecutor 校验并执行 action
  -> runPivot 调用现有透视配置和 Worker 计算
  -> observation 回传 Agent
  -> finalize 生成 Markdown 报告
  -> AgentPanel 展示步骤、结果、失败恢复和报告
```

## 架构分层

### 数据层

负责文件读取、CSV/Excel 解析、表头规范化、单元格值归一化和字段类型推断。

核心文件：

- `src/utils/csv.ts`
- `src/utils/spreadsheet.ts`
- `src/utils/headers.ts`
- `src/utils/cells.ts`
- `src/utils/fields.ts`

### 状态编排层

负责维护当前数据集、透视配置、模板、缓存，并串联导入、计算、导出流程。

核心文件：

- `src/composables/usePivotWorkspace.ts`
- `src/composables/usePivotConfig.ts`
- `src/composables/usePivotDataset.ts`
- `src/composables/usePivotTemplates.ts`

### 计算层

负责纯数据逻辑，不关心 UI。

核心文件：

- `src/utils/pivotEngine.ts`
- `src/workers/pivot.worker.ts`
- `src/composables/usePivotWorker.ts`

### 展示层

负责字段配置、结果表、图表、性能面板和工具栏交互。

核心文件：

- `src/components/pivot/PivotConfigurator.vue`
- `src/components/pivot/PivotResultTable.vue`
- `src/components/pivot/PivotChart.vue`
- `src/components/pivot/PerformancePanel.vue`
- `src/pages/PivotPage.vue`

### Agent 层

负责把自然语言任务转成受控工具调用，并保证结论来自真实透视结果。

核心文件：

- `src/composables/useAnalysisAgent.ts`
- `src/agent/buildAgentContext.ts`
- `src/agent/agentToolExecutor.ts`
- `src/agent/validateAgentConfig.ts`
- `src/components/agent/AgentPanel.vue`
- `server/index.mjs`

## 项目亮点

### 1. 透视引擎与 UI 解耦

核心计算入口是：

```text
DataRow[] + PivotConfig -> PivotMatrixResult
```

UI 层只负责收集配置和展示结果，聚合逻辑集中在 `src/utils/pivotEngine.ts`。这样做的好处是计算逻辑可单测、可复用，也便于后续扩展日期分组、小计、自定义聚合等能力。

### 2. Web Worker 隔离重计算

透视分析需要执行筛选、分组、聚合、排序和矩阵生成。数据量变大时，这些逻辑放在主线程会影响交互流畅度，因此项目通过 `src/workers/pivot.worker.ts` 承载计算，主线程通过 `src/composables/usePivotWorker.ts` 管理请求和结果。

当前版本通过 `datasetId + requestId` 丢弃过期结果，避免快速切换数据集或连续变更配置时旧结果覆盖新视图。

### 3. 基础虚拟滚动控制 DOM 压力

`src/components/pivot/PivotResultTable.vue` 只渲染可见区域和 buffer 行，用 spacer 撑开滚动高度，减少大结果集下的 DOM 节点数量。

当前实现是行虚拟滚动，还没有做列虚拟化。因此当列维度组合很多时，横向渲染仍是后续优化点。

### 4. IndexedDB 与 localStorage 兜底

`src/db/pivotDb.ts` 使用 Dexie 封装 IndexedDB，用于保存最近数据集、配置和模板。localStorage 作为小数据兜底，保证 IndexedDB 不可用时仍有基本恢复能力。

### 5. 导入、分析、展示、导出形成闭环

项目不是只做一个计算函数，而是串联了文件导入、字段推断、透视配置、Worker 计算、表格/图表展示、本地缓存和导出，适合说明一个数据处理型前端应用的完整工作流。

### 6. Agent 工具调用与失败恢复

Agent 不直接操作 DOM，也不直接修改原始数据。模型只返回白名单 action，前端工具层负责校验字段、校验聚合函数、应用透视配置并读取 Worker 真实结果。

如果 Agent 返回不存在字段，`validateAgentConfig` 会拒绝配置，`runPivot` 不会调用 `applyConfig`，因此不会污染当前透视状态。失败 observation 会回传后端，系统会重新规划一次可执行 action；UI 同时展示失败步骤、错误原因和手动重试按钮。

## 性能验证方式

项目内置 10k / 50k / 100k 行压测数据入口，建议用固定环境重复测试，避免只凭主观体验描述性能。

以下为本机 Node 基准测试结果，使用项目内置 `generatePerformanceDataset`、`inferFields` 和 `computePivot`，每组重复 7 次取中位数。测试时间：2026-05-01；环境：Windows x64，Node.js v24.11.1；透视配置：`region + customerId` 行维度、`channel` 列维度、`sales sum + profit avg` 指标、按总计降序。

| 数据量 | 数据生成耗时 | 字段推断耗时 | structuredClone 耗时 | 透视计算耗时 | 结果分组数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10k | 2.96ms | 3.75ms | 14.56ms | 12.68ms | 2,000 |
| 50k | 11.58ms | 18.61ms | 76.16ms | 52.10ms | 10,000 |
| 100k | 20.38ms | 40.86ms | 146.79ms | 115.83ms | 20,000 |

结论：当前纯计算链路在 100k 行下仍可控制在约 116ms，但主线程到 Worker 的结构化克隆成本约 147ms，已经超过计算本身，是后续优化重点。浏览器端仍建议补充 Chrome Performance 录制，单独记录真实导入、Worker 通信、首屏渲染和滚动帧率。

建议测试流程：

1. 启动开发环境或构建后预览环境。
2. 点击压测数据入口，分别生成 10k、50k、100k 行数据。
3. 记录性能面板中的生成、导入、计算、渲染指标。
4. 使用 Chrome DevTools Performance 录制导入、计算、切换图表和滚动过程。
5. 每组数据重复 3 次，取中位数。
6. 记录浏览器版本、CPU、内存和是否使用开发环境。

性能结论建议围绕下面三类瓶颈分析：

- 计算瓶颈：聚合、分组、排序是否耗时。
- 传输瓶颈：主线程和 Worker 间复制大数据是否耗时。
- 渲染瓶颈：结果行数、列数和 DOM 数量是否造成卡顿。

## 测试覆盖

当前已包含：

- CSV 解析单元测试。
- 单元格值归一化测试。
- 透视引擎单元测试。
- Worker 通信相关测试，覆盖旧 `requestId` 和旧 `datasetId` 结果丢弃。
- Agent 配置校验测试，覆盖非法字段、非法聚合、非数值字段聚合降级和非法排序。
- Agent 工具执行器测试，覆盖非法 action、`runPivot` 成功、`runPivot` 失败不污染配置和读取当前结果。
- 核心工作流 E2E 测试。
- Agent E2E 测试，覆盖区域销售分析、连续上下文分析和坏字段自动恢复。

最近一次本地验证结果：

```text
npm run lint      # passed
npm test          # 7 files, 33 tests passed
npm run build     # passed
npm run test:e2e  # 7 tests passed
```

建议继续补充：

- 空 CSV。
- 重复表头。
- 引号内换行 CSV。
- 筛选后无结果。
- 非数字字段执行 `sum`。
- 模板字段和当前数据集不匹配。

## 已知限制

### 不是完整电子表格产品

当前项目聚焦透视分析闭环，不包含单元格编辑、公式系统、多工作表、撤销重做和协作能力。

### 只有行虚拟滚动

当前只优化了结果行很多的场景，列很多时仍会全量渲染。高维列组合场景下还需要列虚拟化或列裁剪策略。

### 图表能力仍偏基础

当前图表只取首个指标和前 30 条结果，暂未完整支持多指标切换、Top N 配置和更复杂的透视图表映射。

### Worker 过期结果处理还可加强

当前通过 `datasetId + requestId` 丢弃过期结果，但这不等于真正取消 Worker 中正在执行的长任务。后续可以补充更明确的任务生命周期管理和长任务取消策略。

### 透视能力还是基础版本

当前支持基础分组和聚合，还未实现多级 subtotal、日期分组、自定义聚合、字段格式化和更复杂的排序策略。

### Agent API 仍是单接口兼容模式

当前 Agent 流程仍复用 `POST /api/agent/chat`，通过 `phase: "plan" | "finalize"` 区分规划和报告生成。后续可以拆成 `/api/agent/plan` 和 `/api/agent/finalize`，让接口语义更清晰。

## 后续路线图

### P0：Agent 闭环 MVP（已完成）

- 已扩展 Agent Run、Step、Action、Observation 类型模型。
- 已新增前端工具执行器。
- 已支持 actions 顺序执行、Worker 真实计算和 observation 回传。
- 已在 Agent 面板展示步骤、参数、结果和报告。
- 已增加 Agent E2E 验收。

### P1：多步任务和失败恢复（已完成）

- 已支持多 action 顺序执行。
- 已支持 action 失败后回传 observation 并重新规划一次。
- 已支持“继续分析利润”“换成按渠道看”等连续上下文。
- 已补充 `validateAgentConfig` 和 `agentToolExecutor` 单元测试。
- 已在 UI 增加失败原因和“重新执行”按钮。

### P2：报告沉淀

- 报告增加标题、数据集名、分析目标、执行步骤、核心结论和局限性。
- `ReportPage.vue` 展示最近一次 Agent 报告。
- 支持保存报告到 IndexedDB。
- 支持刷新后恢复报告。

### P3：工程与展示

- 增加 Agent 架构图和安全边界说明。
- 增加演示截图或录屏。
- 增加性能说明：Agent 不发送完整数据，只发送摘要。
- 增加 CI，自动运行 lint、unit test、build 和 E2E。

### 透视分析增强

- 继续优化 Worker 任务生命周期，减少已过期长任务的无效计算。
- 补齐 CSV/Excel 边界测试。
- 强化脏数据、异常表头、行列不一致等处理。
- 优化主线程与 Worker 之间的大数据复制成本。
- 增加日期字段分组能力，支持年/月/日。
- 增加多级 subtotal。
- 增加列虚拟化。
- 支持图表指标切换和 Top N 配置。
- 增强表格交互，例如列宽、排序和显示格式。
- 优化导出格式一致性。
- 明确空值展示策略。
