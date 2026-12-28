// 独立黑盒 verifier（Nest.js + Angular 图书借阅服务重构迁移）
// 只通过 HTTP 断言 task.md 契约 + 前端 store 模块导出契约，不读取参考解源码。
// 用法：
//   node verifier/run.mjs
//   node verifier/run.mjs --server workspace/app.js --label workspace
//   node verifier/run.mjs --server verifier/negatives/hardcoded/server.js --label hardcoded
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
const serverPath = path.resolve(root, arg('server', 'reference-solution/server.js'));
const label = arg('label', path.basename(path.dirname(serverPath)) + '/' + path.basename(serverPath));
const PORT = 3500 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('PASS  ' + name);
  } catch (e) {
    failed += 1;
    failures.push(name + ': ' + e.message);
    console.log('FAIL  ' + name + ' - ' + e.message);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}

async function req(method, p, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + p, opts);
  let json = null;
  try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}

function assertError(res, status, code) {
  assert(res.status === status, `期望 HTTP ${status}，实际 ${res.status} body=${JSON.stringify(res.json)}`);
  assert(res.json && res.json.error && res.json.error.code === code,
    `期望 error.code=${code}，实际 ${JSON.stringify(res.json)}`);
  assert(typeof res.json.error.message === 'string' && res.json.error.message.length > 0, 'error.message 必须为非空字符串');
}

const child = spawn(process.execPath, [serverPath], {
  cwd: path.dirname(serverPath),
  env: { ...process.env, PORT: String(PORT), SEED_PATH: path.join(root, 'reference-solution/data/seed.json') },
  stdio: 'ignore',
});

async function waitHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.status === 200) return true;
    } catch (e) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

try {
  const up = await waitHealth();
  if (!up) {
    console.log('FATAL 服务未能在 7.5 秒内启动: ' + serverPath);
    child.kill();
    process.exit(2);
  }
  console.log('=== 验收对象: ' + label + ' ===');

  await test('health: GET /api/health 200 且字段完整', async () => {
    const r = await req('GET', '/api/health');
    assert(r.status === 200 && r.json.status === 'ok' && r.json.version === '1.0.0', JSON.stringify(r.json));
  });

  await test('books: 默认分页 page=1/page_size=10/total=10/total_pages=1', async () => {
    const r = await req('GET', '/api/books');
    assert(r.status === 200, 'HTTP ' + r.status);
    const d = r.json;
    assert(d && Array.isArray(d.items) && d.page === 1 && d.page_size === 10 && d.total === 10 && d.total_pages === 1,
      JSON.stringify(d && { page: d.page, page_size: d.page_size, total: d.total, total_pages: d.total_pages, items: d.items && d.items.length }));
    assert(d.items.length === 10 && d.items[0].id === 'B-2010', '首条应为 B-2010');
  });

  await test('books: page_size=4 分 3 页，第 3 页 2 条', async () => {
    const p1 = await req('GET', '/api/books?page=1&page_size=4');
    const p3 = await req('GET', '/api/books?page=3&page_size=4');
    assert(p1.json.items.length === 4 && p1.json.total_pages === 3, JSON.stringify({ n: p1.json.items.length, tp: p1.json.total_pages }));
    assert(p3.json.items.length === 2 && p3.json.page === 3, JSON.stringify({ n: p3.json.items.length, page: p3.json.page }));
  });

  await test('books: category=tech 返回 4 条且全为 tech', async () => {
    const r = await req('GET', '/api/books?category=tech&page_size=50');
    assert(r.status === 200 && r.json.total === 4, 'total=' + (r.json && r.json.total));
    assert(r.json.items.every((b) => b.category === 'tech'), '含非 tech 项');
  });

  await test('books: q 搜索 title（重构→B-2007）与 author 大小写不敏感（martin→2 条）', async () => {
    const a = await req('GET', '/api/books?q=' + encodeURIComponent('重构'));
    assert(a.json.total === 1 && a.json.items[0].id === 'B-2007', 'q=重构 total=' + a.json.total);
    const b = await req('GET', '/api/books?q=martin');
    assert(b.json.total === 3 && b.json.items.some((x) => x.id === 'B-2001') && b.json.items.some((x) => x.id === 'B-2010'), 'q=martin total=' + b.json.total);
  });

  await test('books: available=true 10 条 / available=false 0 条 total_pages=0', async () => {
    const a = await req('GET', '/api/books?available=true&page_size=50');
    assert(a.json.total === 10, 'available=true total=' + a.json.total);
    const b = await req('GET', '/api/books?available=false');
    assert(b.json.total === 0 && b.json.total_pages === 0 && b.json.items.length === 0, JSON.stringify({ total: b.json.total, tp: b.json.total_pages }));
  });

  await test('books: 非法 category/page/page_size → 422 INVALID_PARAMS', async () => {
    assertError(await req('GET', '/api/books?category=cooking'), 422, 'INVALID_PARAMS');
    assertError(await req('GET', '/api/books?page=0'), 422, 'INVALID_PARAMS');
    assertError(await req('GET', '/api/books?page_size=51'), 422, 'INVALID_PARAMS');
  });

  await test('books: 详情 B-2001 200 / B-9999 404 NOT_FOUND', async () => {
    const a = await req('GET', '/api/books/B-2001');
    assert(a.status === 200 && a.json.item.id === 'B-2001', JSON.stringify(a.json));
    assertError(await req('GET', '/api/books/B-9999'), 404, 'NOT_FOUND');
  });

  await test('books: 新建合法 201（B-2011，available=total，version=1）', async () => {
    const r = await req('POST', '/api/books', { title: ' 流式系统 ', author: ' Tyler Akidau ', category: 'tech', total_copies: 5 });
    assert(r.status === 201, 'HTTP ' + r.status + ' ' + JSON.stringify(r.json));
    const it = r.json.item;
    assert(it.id === 'B-2011' && it.available_copies === 5 && it.total_copies === 5 && it.version === 1, JSON.stringify(it));
    assert(it.title === '流式系统' && it.author === 'Tyler Akidau', '应 trim');
  });

  await test('books: 新建校验（缺 author / total_copies=0 / category 非法）→ 422 VALIDATION_ERROR', async () => {
    assertError(await req('POST', '/api/books', { title: 'x', category: 'tech', total_copies: 1 }), 422, 'VALIDATION_ERROR');
    assertError(await req('POST', '/api/books', { title: 'x', author: 'y', category: 'tech', total_copies: 0 }), 422, 'VALIDATION_ERROR');
    assertError(await req('POST', '/api/books', { title: 'x', author: 'y', category: 'cooking', total_copies: 1 }), 422, 'VALIDATION_ERROR');
  });

  await test('books: PATCH B-2002 version 1→2 成功；旧 version 409 VERSION_CONFLICT', async () => {
    const r = await req('PATCH', '/api/books/B-2002', { version: 1, title: '人类简史（修订版）' });
    assert(r.status === 200 && r.json.item.version === 2 && r.json.item.title === '人类简史（修订版）', JSON.stringify(r.json));
    assertError(await req('PATCH', '/api/books/B-2002', { version: 1, title: '不应生效' }), 409, 'VERSION_CONFLICT');
    const g = await req('GET', '/api/books/B-2002');
    assert(g.json.item.title === '人类简史（修订版）', '冲突时不应修改');
  });

  await test('loans: 借书合法 201（M-002 借 B-2005，due=borrowed_at+14天，库存-1）', async () => {
    const r = await req('POST', '/api/loans', { book_id: 'B-2005', member_id: 'M-002', borrowed_at: '2026-12-28T00:00:00.000Z' });
    assert(r.status === 201, 'HTTP ' + r.status + ' ' + JSON.stringify(r.json));
    const it = r.json.item;
    assert(it.id === 'L-3005' && it.status === 'active' && it.version === 1 && it.fine_cents === 0, JSON.stringify(it));
    assert(it.due_date === '2027-01-11T00:00:00.000Z', 'due_date=' + it.due_date);
    assert(it.returned_at === null, 'returned_at 应为 null');
    const g = await req('GET', '/api/books/B-2005');
    assert(g.json.item.available_copies === 2, 'B-2005 available=' + g.json.item.available_copies);
  });

  await test('loans: 同读者同书重复借阅 → 409 DUPLICATE_LOAN', async () => {
    assertError(await req('POST', '/api/loans', { book_id: 'B-2005', member_id: 'M-002' }), 409, 'DUPLICATE_LOAN');
  });

  await test('loans: 库存不足 → 409 BOOK_UNAVAILABLE', async () => {
    const ok = await req('POST', '/api/loans', { book_id: 'B-2008', member_id: 'M-002' });
    assert(ok.status === 201, 'M-002 借 B-2008 应成功: ' + ok.status);
    assertError(await req('POST', '/api/loans', { book_id: 'B-2008', member_id: 'M-003' }), 409, 'BOOK_UNAVAILABLE');
  });

  await test('loans: 借阅上限 3 本 → 第 4 本 422 LOAN_LIMIT_EXCEEDED', async () => {
    for (const bid of ['B-2002', 'B-2004', 'B-2006']) {
      const r = await req('POST', '/api/loans', { book_id: bid, member_id: 'M-003' });
      assert(r.status === 201, `M-003 借 ${bid} 应成功: ${r.status} ${JSON.stringify(r.json)}`);
    }
    assertError(await req('POST', '/api/loans', { book_id: 'B-2009', member_id: 'M-003' }), 422, 'LOAN_LIMIT_EXCEEDED');
  });

  await test('loans: 借不存在书 404 NOT_FOUND；非法 borrowed_at 422 VALIDATION_ERROR', async () => {
    assertError(await req('POST', '/api/loans', { book_id: 'B-9999', member_id: 'M-001' }), 404, 'NOT_FOUND');
    assertError(await req('POST', '/api/loans', { book_id: 'B-2009', member_id: 'M-001', borrowed_at: 'not-a-date' }), 422, 'VALIDATION_ERROR');
  });

  await test('return: 逾期 4 天归还 L-3001 → fine=200 分，status returned，version 2，库存+1', async () => {
    const r = await req('POST', '/api/loans/L-3001/return', { returned_at: '2026-12-28T08:00:00.000Z' });
    assert(r.status === 200, 'HTTP ' + r.status + ' ' + JSON.stringify(r.json));
    const it = r.json.item;
    assert(it.status === 'returned' && it.fine_cents === 200 && it.version === 2 && it.returned_at === '2026-12-28T08:00:00.000Z', JSON.stringify(it));
    const g = await req('GET', '/api/books/B-2003');
    assert(g.json.item.available_copies === 4, 'B-2003 available=' + g.json.item.available_copies);
  });

  await test('return: 未逾期归还 L-3002 → fine=0', async () => {
    const r = await req('POST', '/api/loans/L-3002/return', { returned_at: '2026-12-28T08:00:00.000Z' });
    assert(r.status === 200 && r.json.item.fine_cents === 0 && r.json.item.status === 'returned', JSON.stringify(r.json));
  });

  await test('return: 已归还 L-3003 → 422 INVALID_TRANSITION；returned_at 早于 borrowed_at → 422 VALIDATION_ERROR', async () => {
    assertError(await req('POST', '/api/loans/L-3003/return', {}), 422, 'INVALID_TRANSITION');
    assertError(await req('POST', '/api/loans/L-3005/return', { returned_at: '2026-12-27T00:00:00.000Z' }), 422, 'VALIDATION_ERROR');
  });

  await test('return: 不存在借阅 → 404 NOT_FOUND', async () => {
    assertError(await req('POST', '/api/loans/L-9999/return', {}), 404, 'NOT_FOUND');
  });

  await test('并发: 同一 active 借阅两个并发 return 恰好一个 200 一个 422', async () => {
    const b = await req('POST', '/api/loans', { book_id: 'B-2009', member_id: 'M-001' });
    assert(b.status === 201, 'M-001 借 B-2009 应成功: ' + b.status + ' ' + JSON.stringify(b.json));
    const id = b.json.item.id;
    const [x, y] = await Promise.all([
      req('POST', `/api/loans/${id}/return`, {}),
      req('POST', `/api/loans/${id}/return`, {}),
    ]);
    const codes = [x.status, y.status].sort((a, c) => a - c);
    assert(codes[0] === 200 && codes[1] === 422, '实际状态码 ' + JSON.stringify([x.status, y.status]));
  });

  await test('loans 列表: status=active 分页结构且全为 active', async () => {
    const r = await req('GET', '/api/loans?status=active&page_size=50');
    assert(r.status === 200 && Array.isArray(r.json.items), JSON.stringify(r.json));
    assert(r.json.total === 5 && r.json.items.every((l) => l.status === 'active'), 'total=' + r.json.total);
  });

  await test('loans 列表: member_id=M-001 过滤；status 非法 422 INVALID_PARAMS', async () => {
    const r = await req('GET', '/api/loans?member_id=M-001&page_size=50');
    assert(r.status === 200 && r.json.items.length >= 3 && r.json.items.every((l) => l.member_id === 'M-001'), 'n=' + (r.json.items && r.json.items.length));
    assertError(await req('GET', '/api/loans?status=closed'), 422, 'INVALID_PARAMS');
  });

  await test('stats: 精确核对（books 11 / copies 27 / available 22 / active 5 / overdue 0 / fines 300）', async () => {
    const r = await req('GET', '/api/stats');
    assert(r.status === 200, 'HTTP ' + r.status);
    const s = r.json;
    assert(s.books_total === 11 && s.copies_total === 27 && s.copies_available === 22, JSON.stringify(s));
    assert(s.loans_active === 5 && s.loans_overdue === 0 && s.fines_total_cents === 300, JSON.stringify(s));
  });

  await test('错误体: 未知路由 404 NOT_FOUND 统一格式', async () => {
    assertError(await req('GET', '/api/nope'), 404, 'NOT_FOUND');
  });

  await test('回归: books 分页不重不漏（11 条 page_size=3 → 4 页去重 11）', async () => {
    const ids = [];
    for (let p = 1; p <= 4; p++) {
      const r = await req('GET', `/api/books?page=${p}&page_size=3`);
      assert(r.json.total_pages === 4, 'total_pages=' + r.json.total_pages);
      ids.push(...r.json.items.map((x) => x.id));
    }
    assert(ids.length === 11 && new Set(ids).size === 11, `共 ${ids.length} 去重 ${new Set(ids).size}`);
  });

  await test('前端 store: createLoansStore 加载/错误/翻页契约', async () => {
    const modUrl = pathToFileURL(path.join(root, 'reference-solution/frontend/loans.store.js')).href;
    const mod = await import(modUrl);
    const createLoansStore = mod.createLoansStore || (mod.default && mod.default.createLoansStore);
    assert(typeof createLoansStore === 'function', '缺少 createLoansStore 导出');
    let failBorrow = false;
    const fakeApi = {
      async listLoans(params) {
        return { items: [{ id: 'L-1', status: 'active' }, { id: 'L-2', status: 'returned' }], page: params.page || 1, total: 2 };
      },
      async listBooks() { return { items: [], page: 1, total: 0 }; },
      async borrow() { if (failBorrow) { const e = new Error('no stock'); e.code = 'BOOK_UNAVAILABLE'; throw e; } return { item: { id: 'L-3' } }; },
      async returnLoan() { return { item: { id: 'L-1' } }; },
    };
    const store = createLoansStore(fakeApi);
    assert(store.state && store.state.loading === false && store.state.error === null && store.state.page === 1 && store.state.total === 0,
      '初始 state 不符: ' + JSON.stringify(store.state));
    await store.loadLoans();
    assert(store.state.loans.length === 2 && store.state.total === 2 && store.state.error === null && store.state.loading === false,
      'loadLoans 后 state: ' + JSON.stringify(store.state));
    failBorrow = true;
    await store.borrow({ book_id: 'B-1', member_id: 'M-1' });
    assert(store.state.error === 'BOOK_UNAVAILABLE', 'error=' + store.state.error);
    failBorrow = false;
    await store.setPage(2);
    assert(store.state.page === 2 && store.state.error === null, 'setPage 后: ' + JSON.stringify(store.state));
  });
} finally {
  child.kill();
}

console.log(`\n=== 结果（${label}）：${passed} passed, ${failed} failed ===`);
if (failed > 0) {
  console.log('失败项：\n- ' + failures.join('\n- '));
  process.exit(1);
}
process.exit(0);
