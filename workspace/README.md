# 青禾图书室 · 借阅服务（旧版，迁移起点）

单文件 Express 应用，内存数组模拟数据集合，启动时加载 `data/seed.json`（10 本虚构图书、4 条虚构借阅记录）。

## 启动

```bash
npm install
node app.js            # 默认 3000，可用 PORT 指定
```

## 现状与迁移目标

当前版本仅作迁移起点：图书列表全量返回、无校验、无借阅规则、无逾期罚金、无统计接口、错误格式不统一（详见 `app.js` 中的 `TODO(21791)` 与 `../task.md` 的契约）。

迁移后应拆分为 Nest.js 风格模块（controller/service/repository/domain）并满足 `../task.md` 中的全部接口契约与前端 store 模块契约。
