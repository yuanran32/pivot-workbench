# Excel-Like Pivot

一个基于 **Vue 3 + TypeScript** 的前端透视分析原型项目，聚焦 **数据导入、透视配置、聚合计算、结果展示、图表联动、导出与本地缓存** 的完整闭环。

> 这不是一个完整 Excel 克隆项目，而是一个更偏工程展示和数据分析场景的轻量透视分析工具原型。

## Preview

这个项目适合用于展示以下前端工程能力：

- 数据处理型前端应用的整体设计
- Web Worker 隔离重计算
- 透视表矩阵生成
- 大结果集下的基础虚拟滚动
- IndexedDB 本地缓存恢复
- 图表、导出、压测等分析工具能力

## Features

### Data Import

- 支持导入 **CSV** 文件
- 支持导入 **Excel `.xlsx / .xls`** 文件
- 自动读取首个工作表
- 自动过滤空行
- 统一处理空表头与重复表头

### Field Modeling

- 自动推断字段类型：`string / number / date / boolean`
- 统一归一化空值
- 对前导 0、长数字字符串、编号/手机号/id/code 等字段保守处理，避免误转数字

### Pivot Configuration

支持基础透视分析配置：

- Rows
- Columns
- Values
- Filters
- Sort

支持的聚合函数：

- `sum`
- `count`
- `avg`
- `min`
- `max`

### Pivot Result Rendering

- 渲染透视矩阵结果
- 展示行头、列头、行总计、列总计、总计行
- 支持基础条件格式：
  - 热力色
  - Top N 高亮
  - 阈值高亮

### Chart Integration

支持基于透视结果生成图表：

- 柱状图
- 折线图
- 饼图

并支持导出当前图表为 PNG。

### Local Cache & Templates

- 使用 **IndexedDB** 保存最近一次数据集
- 保存最近一次透视配置
- 支持保存、应用、删除、重命名模板
- IndexedDB 不可用时使用 localStorage 做小数据兜底

### Export

支持导出：

- 原始数据 CSV
- 原始数据 Excel
- 透视结果 CSV
- 透视结果 Excel
- 图表 PNG

### Performance Demo

- 可生成 **10k / 50k / 100k** 行测试数据
- 展示数据生成、导入、计算、渲染等指标
- 用于说明大数据量场景下的处理链路

### Test Coverage

当前已包含：

- CSV 解析单元测试
- 单元格值归一化测试
- 透视引擎单元测试
- Worker 通信相关测试
- 核心工作流 E2E 测试

---

## Tech Stack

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

---

## Project Structure

```text
src/
  components/pivot/       # 字段面板、配置区、结果表、图表、性能面板
  composables/            # 业务状态与 Worker 调用封装
  db/                     # IndexedDB / localStorage 缓存
  pages/                  # 页面编排
  types/                  # 核心类型定义
  utils/                  # CSV、Excel、字段处理、透视引擎、导出、压测数据
  workers/                # pivot.worker.ts

tests/e2e/                # Playwright 端到端测试
```

---

## Architecture

### Data Flow

```text
CSV / Excel
  -> parseCsv / parseSpreadsheetFile
  -> normalizeHeaders / normalizeCellValue / inferFields
  -> DataRow[] + FieldMeta[]
  -> PivotConfig
  -> Web Worker computePivot
  -> PivotMatrixResult
  -> Table / Chart / Export / Benchmark Panel
```

### Layer Responsibilities

#### 1. Data Layer

负责文件读取、CSV / Excel 解析、表头规范化、单元格值归一化。

Core files:

- `src/utils/csv.ts`
- `src/utils/spreadsheet.ts`
- `src/utils/headers.ts`
- `src/utils/cells.ts`
- `src/utils/fields.ts`

#### 2. State & Orchestration Layer

负责：

- 维护当前数据集
- 管理透视配置
- 管理模板与缓存
- 串联导入、计算、导出流程

Core files:

- `src/composables/usePivotWorkspace.ts`
- `src/composables/usePivotConfig.ts`
- `src/composables/usePivotDataset.ts`
- `src/composables/usePivotTemplates.ts`

#### 3. Compute Layer

负责纯数据逻辑，不关心 UI：

- 分组
- 聚合
- 排序
- 矩阵结果生成

Core files:

- `src/utils/pivotEngine.ts`
- `src/workers/pivot.worker.ts`
- `src/composables/usePivotWorker.ts`

#### 4. Presentation Layer

负责字段配置、结果表、图表、性能面板和工具栏交互。

Core files:

- `src/components/pivot/*`
- `src/pages/PivotPage.vue`

---

## Engineering Highlights

### 1. Pivot Engine and UI Are Decoupled

核心设计是：

```text
DataRow[] + PivotConfig -> PivotMatrixResult
```

UI 层不参与聚合计算，只负责配置变更和结果展示。这让核心逻辑更容易测试，也更适合后续扩展 subtotal、日期分组等能力。

### 2. Web Worker Handles Heavy Computation

透视计算涉及：

- 筛选
- 分组
- 聚合
- 排序
- 矩阵生成

这些逻辑在数据量变大时容易阻塞主线程，因此项目将计算放入 Worker 中执行，主线程专注于交互与渲染。

### 3. Virtual Scrolling Reduces DOM Pressure

结果表当前实现了**按行的基础虚拟滚动**，只渲染可见区域及少量 buffer 行，用于控制大结果集下的 DOM 数量和渲染开销。

### 4. Local Persistence Improves Tooling Experience

项目通过 IndexedDB 持久化最近数据集、配置和模板，并用 localStorage 进行小数据兜底。刷新页面后仍可恢复最近一次分析上下文。

### 5. Heavy Dependencies Are Lazy-Loaded

- `xlsx` 在导入/导出 Excel 时再加载
- `echarts` 在进入图表视图时再加载

这样可以减少主包体积，避免无关能力影响首屏体验。

---

## Getting Started

### Install

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Lint

```bash
npm run lint
```

### Unit Tests

```bash
npm test
```

### E2E Tests

```bash
npm run test:e2e
```

---

## Implemented Modules

如果你想快速了解当前项目已经完成了什么，可以从下面这些模块看起：

- 数据导入：CSV / Excel
- 字段建模：类型推断与值归一化
- 透视配置：Rows / Columns / Values / Filters / Sort
- 透视引擎：分组、聚合、排序、矩阵生成
- Worker 计算：隔离重计算
- 结果展示：透视表、总计、条件格式
- 图表联动：柱状图 / 折线图 / 饼图
- 本地缓存：数据集、配置、模板
- 数据导出：CSV / Excel / PNG
- 压测面板：10k / 50k / 100k 数据演示
- 测试覆盖：unit + e2e

---

## Current Limitations

为了控制项目范围，当前版本仍有明确边界：

### 1. Not a Full Excel Clone

当前项目聚焦透视分析闭环，不包含完整电子表格编辑能力，例如：

- 单元格编辑
- 公式系统
- 多工作表协同
- 权限与多人协作

### 2. Only Row Virtualization Is Implemented

当前只对“行很多”的场景进行了优化，**列很多时仍为全量渲染**。在高维列组合场景下，横向性能还有明显优化空间。

### 3. Chart Capability Is Still Basic

图表联动已可用，但暂未完整支持：

- 多指标灵活切换
- Top N 配置
- 更复杂的透视图表映射策略
- 更深入的交互分析能力

### 4. Dropping Stale Worker Results Is Not the Same as Cancelling Work

当前通过 `requestId` 丢弃过期结果，能降低乱序覆盖风险，但并不代表已经实现真正意义上的长任务取消。

### 5. Pivot Capability Is Still a Base Version

当前已支持基础分组和聚合，但还未实现：

- 多级 subtotal
- 日期字段按年 / 季 / 月 / 日分组
- 更强的排序与显示格式控制
- 更细粒度的字段统计能力

---

## Roadmap

### P0 - Correctness and Robustness

- 补齐 CSV / Excel 边界测试
- 强化脏数据、异常表头、行列不一致等处理
- 给 Worker 结果链路增加更稳的 `datasetId` 隔离
- 优化主线程与 Worker 之间的大数据复制成本

### P1 - Performance and Analysis Capability

- 增加列虚拟化
- 增加日期分组能力（年 / 季 / 月 / 日）
- 增加多级 subtotal
- 补强排序、格式化和字段别名能力

### P2 - Product Experience

- 图表指标切换与 Top N 配置
- 表格交互增强（列宽、排序、显示格式）
- 更完整的导出格式一致性
- 更清晰的空值展示策略

### P3 - Documentation and Showcase

- 补充截图与流程图
- 补充性能压测说明
- 增加更多 E2E 回归用例
- 增加设计权衡与已知限制说明

---

## Recommended Reading Order

如果是第一次阅读这个项目，建议按下面顺序看源码：

1. `src/pages/PivotPage.vue`
2. `src/composables/usePivotWorkspace.ts`
3. `src/utils/pivotEngine.ts`
4. `src/composables/usePivotWorker.ts`
5. `src/workers/pivot.worker.ts`
6. `src/components/pivot/PivotResultTable.vue`
7. `src/db/pivotDb.ts`

这样可以更快建立对“数据流、计算链路、展示方式”的整体理解。

---

## Summary

这个项目的重点不在于“复刻 Excel”，而在于展示一个数据处理型前端项目如何围绕以下问题展开：

- 如何导入并清洗数据
- 如何建模字段
- 如何做透视分析配置
- 如何隔离重计算
- 如何控制大结果集渲染成本
- 如何把分析结果与图表、导出、缓存能力串起来

如果你正在寻找一个适合课程展示、答辩或前端面试讲解的数据分析类项目，这个项目更适合作为一个 **工程导向的透视分析原型** 来理解和介绍。
