// 青禾图书室 · 旧版单文件借阅服务（迁移起点）
// 已知问题（TODO(21791)）：
// 1) 路由直接操作数组，无分层（modules/controller/service/repository/domain）；
// 2) GET /api/books 全量返回，无分页/分类/可借/搜索过滤；
// 3) POST /api/loans 无任何校验（可超借、可重复借、无上限、不设 due_date）；
// 4) POST /api/loans/:id/return 直接改状态、不算逾期罚金；
// 5) 缺少 GET /api/loans 列表与 GET /api/stats；
// 6) 错误响应格式不统一（直接 res.status(...).send('...')）。
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'seed.json'), 'utf8'));
const books = seed.books.slice(); // 内存“集合”，重启即重置
const loans = seed.loans.slice();

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0' });
});

// TODO(21791): 分页 + category/q/available 过滤 + 稳定排序
app.get('/api/books', (req, res) => {
  res.json(books);
});

// TODO(21791): 详情 404 需统一错误体
app.get('/api/books/:id', (req, res) => {
  const b = books.find((x) => x.id === req.params.id);
  if (!b) return res.status(404).send('not found');
  res.json(b);
});

// TODO(21791): 新建图书校验与默认值
app.post('/api/books', (req, res) => {
  const body = req.body || {};
  const b = {
    id: 'B-' + (2011 + books.length - 10),
    title: body.title,
    author: body.author,
    category: body.category,
    total_copies: body.total_copies,
    available_copies: body.total_copies,
    version: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  books.push(b);
  res.status(201).json(b);
});

// TODO(21791): 乐观锁 version 校验
app.patch('/api/books/:id', (req, res) => {
  const b = books.find((x) => x.id === req.params.id);
  if (!b) return res.status(404).send('not found');
  Object.assign(b, req.body || {});
  b.updated_at = new Date().toISOString();
  res.json(b);
});

// TODO(21791): 借书校验（库存/重复借阅/上限/borrowed_at）与 due_date
app.post('/api/loans', (req, res) => {
  const body = req.body || {};
  const book = books.find((x) => x.id === body.book_id);
  if (!book) return res.status(404).send('book not found');
  book.available_copies -= 1;
  const loan = {
    id: 'L-' + (3005 + loans.length - 4),
    book_id: body.book_id,
    member_id: body.member_id,
    status: 'active',
    borrowed_at: new Date().toISOString(),
    due_date: null,
    returned_at: null,
    fine_cents: 0,
    version: 1,
  };
  loans.push(loan);
  res.status(201).json(loan);
});

// TODO(21791): 状态机 + 逾期罚金计算
app.post('/api/loans/:id/return', (req, res) => {
  const loan = loans.find((x) => x.id === req.params.id);
  if (!loan) return res.status(404).send('loan not found');
  loan.status = 'returned';
  loan.returned_at = new Date().toISOString();
  const book = books.find((x) => x.id === loan.book_id);
  if (book) book.available_copies += 1;
  res.json(loan);
});

// TODO(21791): 新增 GET /api/loans 与 GET /api/stats

app.listen(process.env.PORT || 3000, () => {
  console.log('library-service (legacy) listening on ' + (process.env.PORT || 3000));
});
