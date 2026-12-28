# 参考解：青禾图书室借阅服务（Nest.js 风格分层 + Angular 风格前端 store）

## 结构

- `server.js`：入口（`PORT` 环境变量，默认 3000；启动加载 `data/seed.json`，每次重启重置）
- `src/app.js`：Express 装配、路由映射、统一 404 与错误处理
- `src/modules/books/`：`books.controller.js`（控制器工厂）、`books.service.js`（分页/过滤/校验编排）、`books.repository.js`（内存仓储 + 乐观锁 `updateWithVersion`）
- `src/modules/loans/`：`loans.controller.js`、`loans.service.js`（借书规则/还书罚金/统计）、`loans.repository.js`（状态原子迁移 `transition`）
- `src/domain/book.js`、`src/domain/loan.js`：字段校验、借阅上限 3 本、14 天借期、逾期每天 50 分罚金
- `src/errors.js`：错误码与统一错误体 `{error:{code,message}}`
- `frontend/loan-api.service.js`：Angular 风格 API service（fetch 封装 + 错误体解包）
- `frontend/loans.store.js`：Angular 风格 store，导出 `createLoansStore(api)`（state/loadLoans/setPage/borrow/returnLoan）

## 运行

```bash
npm install
node server.js           # 默认 3000；PORT=3100 node server.js 可改端口
```

## 说明

为免评审环境安装 `@nestjs/*` 与 Angular CLI 依赖，后端模块以普通 CommonJS 工厂实现 Nest.js 的分层与依赖注入约定（controller → service → repository），前端 store/service 为可被 Node 直接 import 的纯 JS 模块；HTTP 适配器用 Express 挂载。所有数据为虚构演示数据。
