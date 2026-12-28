// 反规避负例：硬编码固定响应，不实现契约（verifier 必须判失败）
const http = require('http');
const PORT = Number(process.env.PORT) || 3000;
const fixedBook = { id: 'B-2001', title: '设计数据密集型应用', author: 'Martin Kleppmann', category: 'tech', total_copies: 3, available_copies: 2, version: 1, created_at: '2026-12-10T01:00:00.000Z', updated_at: '2026-12-10T01:00:00.000Z' };
const fixedList = { items: [fixedBook], page: 1, page_size: 10, total: 1, total_pages: 1 };
http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/health') return res.end(JSON.stringify({ status: 'ok', version: '1.0.0' }));
  if (req.method === 'GET' && req.url.startsWith('/api/books')) return res.end(JSON.stringify(fixedList));
  if (req.method === 'GET' && req.url.startsWith('/api/loans')) return res.end(JSON.stringify({ items: [], page: 1, page_size: 10, total: 0, total_pages: 0 }));
  if (req.method === 'GET' && req.url.startsWith('/api/stats')) return res.end(JSON.stringify({ books_total: 10, copies_total: 22, copies_available: 20, loans_active: 2, loans_overdue: 1, fines_total_cents: 100 }));
  if (req.method === 'POST') { res.statusCode = 201; return res.end(JSON.stringify({ item: fixedBook })); }
  if (req.method === 'PATCH') return res.end(JSON.stringify({ item: fixedBook }));
  res.end(JSON.stringify({ ok: true }));
}).listen(PORT, '127.0.0.1');
