# ClawHunt 21791 — 图书借阅服务重构迁移（Nest.js + Angular）出题单交付

本交付是一套完整的「Nest.js + Angular 重构迁移」开发任务：任务说明、初始 workspace、参考解、独立 verifier 与运行取证。

## 目录结构

- `task.md`：任务说明与完整接口契约（图书/借阅分页过滤、校验、借书规则、状态机、逾期罚金、乐观锁、统计、统一错误体、前端 store 模块契约）。
- `workspace/`：初始 workspace（旧版单文件 `app.js`：全量列表、无校验、无借阅规则、无罚金、无统计；`data/seed.json` 10 本虚构图书与 4 条借阅记录；`tests/smoke.test.js`；`README.md`）。
- `reference-solution/`：参考解（Nest.js 风格分层 `src/modules/books` / `src/modules/loans`（controller/service/repository）+ `src/domain` 校验与状态机 + `src/errors.js` 统一错误体；Angular 风格前端 `frontend/loan-api.service.js` 与 `frontend/loans.store.js`；`README.md` 说明）。
- `verifier/run.mjs`：独立黑盒验收脚本（Node 18+ 原生 fetch，随机端口自动拉起被测服务；HTTP 断言 + 前端 store 模块行为断言，不读参考解源码）。
- `verifier/negatives/incomplete/`：不完整实现负例（旧版单文件）；`verifier/negatives/hardcoded/`：硬编码规避负例。
- `verifier-output.txt`：参考解完整验收输出（27/27 PASS）真实运行取证。
- `LICENSE`：MIT 授权。

## 快速验证

```bash
# 依赖：Node 18+；先在被测目录 npm install（express）
cd reference-solution && npm install && cd ..

node verifier/run.mjs                                              # 参考解：27/27 PASS，exit 0
node verifier/run.mjs --server workspace/app.js --label workspace  # 初始 workspace：2/27（25 失败），exit 1
node verifier/run.mjs --server verifier/negatives/hardcoded/server.js --label hardcoded  # 负例：2/27，exit 1
```

手动启动参考解：

```bash
cd reference-solution
npm install
PORT=3100 node server.js
```

## 验收对照

| 验收标准 | 对应断言 | 结果 |
|---|---|---|
| 1. 任务说明、初始 workspace、参考解、verifier 齐全 | 目录结构 + task.md + README | PASS |
| 2. 环境能独立启动并稳定复现 | `node server.js` 随机端口拉起 + `/api/health` + `verifier-output.txt` | PASS |
| 3. verifier 独立设计，覆盖功能与回归、正确性、交互 | 27 条断言：图书分页/过滤/搜索 6、边界校验 2、新建/更新 3、借书规则 5（库存/重复/上限/404/校验）、还书 4（逾期罚金/未逾期/状态机/404）、并发还书、借阅列表 2、统计精确核对、统一错误体、分页回归、前端 store 契约 | PASS |
| 4. 不完整实现与规避测试不通过；不同正确实现均通过 | 初始 workspace 2/27、硬编码负例 2/27；verifier 只依赖契约与 HTTP/模块导出，不绑定参考解实现 | PASS |
| 5. 附来源与授权说明 | 全部源码/数据自写、MIT LICENSE、纯虚构数据声明 | PASS |

## 来源与合规声明

全部源码、文档与测试数据由本人从零编写；图书、读者、借阅记录均为虚构演示数据，不含真实生产数据、有效凭证、个人隐私或第三方闭源素材；以 MIT 许可证授权模型训练、评测与改写加工。
