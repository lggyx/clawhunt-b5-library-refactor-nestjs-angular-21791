# 任务说明：图书借阅服务重构迁移（Nest.js + Angular · B5 出题单 #12778）

## 背景与目标

「青禾图书室」的借阅服务最初是一个单文件 Express 脚本：路由回调里直接操作内存数组，没有校验、分页、状态机与并发控制，前端页面把请求与状态逻辑全写在事件回调里。现在需要把它**重构迁移**为 Nest.js 风格的分层模块（module → controller → service → repository + DTO 校验管道），并把前端借阅页的状态逻辑抽成 Angular 风格的可测试 store/service 模块。

候选人需在给定初始 workspace（旧版单文件 `app.js`，可启动但缺陷明确）上完成迁移。参考解位于 `reference-solution/`，独立验收脚本位于 `verifier/`。

## 初始 workspace 内容

- `workspace/app.js`：旧版单文件 Express 应用（内存数组模拟数据集合）。可启动，但：`GET /api/books` 全量返回无分页无过滤；`POST /api/loans` 无任何校验（可超借、可重复借、无上限）；`POST /api/loans/:id/return` 直接改状态、不算逾期；无 `/api/stats`；错误响应格式不统一；业务规则与路由耦合。以 `TODO(21791)` 标出迁移要点。
- `workspace/data/seed.json`：10 本虚构图书、4 条虚构借阅记录（3 个演示读者 `M-001`/`M-002`/`M-003`）。
- `workspace/package.json`、`workspace/tests/smoke.test.js`、`workspace/README.md`。

## 目标接口契约（迁移后必须满足）

统一约定：所有响应 `Content-Type: application/json`；所有错误响应体统一为
`{"error": {"code": "<错误码>", "message": "<可读说明>"}}`。错误码：`VALIDATION_ERROR`、`INVALID_PARAMS`、`INVALID_TRANSITION`、`NOT_FOUND`、`VERSION_CONFLICT`、`BOOK_UNAVAILABLE`、`DUPLICATE_LOAN`、`LOAN_LIMIT_EXCEEDED`、`INTERNAL_ERROR`。

| 方法 | 路径 | 说明 | 成功 | 失败 |
|---|---|---|---|---|
| GET | `/api/health` | 健康检查 | 200 `{status:"ok", version:"1.0.0"}` | — |
| GET | `/api/books` | 图书列表：`category`、`q`、`available`、`page`、`page_size` | 200 `{items, page, page_size, total, total_pages}` | 422 `INVALID_PARAMS` |
| GET | `/api/books/:id` | 图书详情 | 200 `{item}` | 404 `NOT_FOUND` |
| POST | `/api/books` | 新建图书 | 201 `{item}` | 422 `VALIDATION_ERROR` |
| PATCH | `/api/books/:id` | 修改图书（乐观锁） | 200 `{item}` | 404 `NOT_FOUND`；409 `VERSION_CONFLICT`；422 `VALIDATION_ERROR` |
| GET | `/api/loans` | 借阅列表：`status`、`member_id`、`page`、`page_size` | 200 `{items, page, page_size, total, total_pages}` | 422 `INVALID_PARAMS` |
| POST | `/api/loans` | 借书 | 201 `{item}` | 404 `NOT_FOUND`；409 `BOOK_UNAVAILABLE` / `DUPLICATE_LOAN`；422 `VALIDATION_ERROR` / `LOAN_LIMIT_EXCEEDED` |
| POST | `/api/loans/:id/return` | 还书（含逾期罚金） | 200 `{item}` | 404 `NOT_FOUND`；422 `INVALID_TRANSITION` / `VALIDATION_ERROR` |
| GET | `/api/stats` | 统计 | 200 `{books_total, copies_total, copies_available, loans_active, loans_overdue, fines_total_cents}` | — |

### 列表规则

- 分页：`page` 默认 1（≥1 整数）；`page_size` 默认 10（1–50 整数）；非法 → 422 `INVALID_PARAMS`。`total_pages = total===0 ? 0 : ceil(total/page_size)`。
- 图书过滤：`category` 取值 `fiction|tech|history|all`（默认 `all`）；`available` 取值 `true|false|all`（默认 `all`，`true` 仅 `available_copies>0`，`false` 仅 `available_copies===0`）；`q` 对 `title` 与 `author` 做大小写不敏感子串匹配。非法取值 → 422 `INVALID_PARAMS`。
- 图书排序：`created_at` 降序，相同按 `id` 降序。
- 借阅过滤：`status` 取值 `active|returned|all`（默认 `all`）；`member_id` 精确匹配；非法 `status` → 422 `INVALID_PARAMS`；排序 `borrowed_at` 降序、`id` 降序。

### 图书校验与更新

- 新建：`title` 必填字符串 trim 后 1–80；`author` 必填 1–60；`category` 必填且为 `fiction|tech|history`；`total_copies` 必填整数 1–20。新建图书 `available_copies = total_copies`，`version = 1`，`id` 形如 `B-2011` 递增，`created_at`/`updated_at` 为 ISO 字符串。
- 更新（PATCH）：必须带整数 `version` 且等于当前 `version`（否则 409 `VERSION_CONFLICT`，不修改字段）；可改 `title`、`author`、`category`（校验同上）；成功 `version+1`、`updated_at` 更新。

### 借书与还书规则

- 借书 `POST /api/loans`：`book_id`、`member_id` 必填非空字符串；`borrowed_at` 可选 ISO 时间（默认当前时间；非法 → 422 `VALIDATION_ERROR`）。
  - 图书不存在 → 404 `NOT_FOUND`。
  - `available_copies <= 0` → 409 `BOOK_UNAVAILABLE`。
  - 同一 `member_id` 对同一 `book_id` 已有 `active` 借阅 → 409 `DUPLICATE_LOAN`。
  - 同一 `member_id` 的 `active` 借阅已达 3 条 → 422 `LOAN_LIMIT_EXCEEDED`。
  - 成功：`status="active"`，`version=1`，`due_date = borrowed_at + 14 天`，`returned_at=null`，`fine_cents=0`，`id` 形如 `L-3005` 递增；对应图书 `available_copies-1`（图书 `version` 不变）。
- 还书 `POST /api/loans/:id/return`：`returned_at` 可选 ISO 时间（默认当前时间）。
  - 借阅不存在 → 404 `NOT_FOUND`；非 `active` → 422 `INVALID_TRANSITION`；`returned_at` 早于 `borrowed_at` → 422 `VALIDATION_ERROR`。
  - 成功：`status="returned"`，`version+1`，`returned_at` 写入；`fine_cents = max(0, ceil((returned_at - due_date) / 86400000)) * 50`；对应图书 `available_copies+1`。
  - 并发对同一 `active` 借阅还书，必须恰好一个成功（200）、另一个得到 422 `INVALID_TRANSITION`。

### 统计

`GET /api/stats` 返回：`books_total`（图书种数）、`copies_total`（总册数）、`copies_available`（可借册数）、`loans_active`（`active` 借阅数）、`loans_overdue`（`active` 且 `due_date` 早于当前时间的借阅数）、`fines_total_cents`（所有借阅 `fine_cents` 之和）。

### 分层与前端模块契约

- 后端参考解拆分为 Nest.js 风格模块：`src/modules/books/`（controller/service/repository）与 `src/modules/loans/`（controller/service/repository），`src/domain/` 放校验与状态机，`src/errors.js` 放错误码。为免评审环境安装 `@nestjs/*` 依赖，模块写成普通 CommonJS 工厂（`createBooksController(service)` 等）并附轻量 HTTP 适配器 `server.js`（`PORT` 环境变量，默认 3000，启动加载 `data/seed.json`，每次重启重置）。
- 前端模块契约：`reference-solution/frontend/loans.store.js` 导出 `createLoansStore(api)`，其中 `api` 需提供 `listLoans(params)`、`listBooks(params)`、`borrow(payload)`、`returnLoan(id, payload)`（返回 Promise）。store 初始 `state = {loading:false, error:null, loans:[], page:1, total:0}`，暴露 `state`、`loadLoans(params)`、`setPage(n)`、`borrow(payload)`、`returnLoan(id, payload)`；请求成功后 `state.loans`/`state.page`/`state.total` 更新且 `state.error=null`，失败时 `state.error` 为错误码字符串（如 `BOOK_UNAVAILABLE`）。Angular 风格的 `frontend/loan-api.service.js` 封装 fetch 调用。

## 交付要求

1. 四件套齐全：任务说明、初始 workspace、参考解、verifier。
2. 环境可独立启动并稳定复现：`node server.js`（`PORT` 可指定）。
3. `verifier/run.mjs` 为独立黑盒验收脚本（HTTP 断言 + 前端 store 模块行为断言，不读参考解源码）：参考解全过；初始 workspace 与 `verifier/negatives/` 下的不完整/硬编码实现均大量失败。
4. 附来源与授权说明：全部源码与数据自写，MIT 许可，纯虚构数据，无真实生产数据、有效凭证或隐私。

## 验收标准

1. 四件套齐全且 README 列明文件用途。
2. `node verifier/run.mjs` 对参考解全绿（exit 0），对初始 workspace 与负例明确失败（exit 非 0）。
3. 断言 24+ 条：分页/过滤/搜索、校验、借书规则（库存/重复/上限）、状态机、逾期罚金、乐观锁、并发还书、统计、前端 store 行为、统一错误体与回归。
4. 不同正确实现均可通过（verifier 仅依赖本文件契约与 HTTP/模块导出契约）。
5. 来源与授权说明齐备。
