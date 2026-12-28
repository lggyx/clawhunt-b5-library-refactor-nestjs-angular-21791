'use strict';

const { Errors } = require('../../errors');
const { CATEGORIES, normalizeCreate, normalizePatch } = require('../../domain/book');

const INT_RE = /^\d+$/;

function parseIntParam(raw, name, def, min, max) {
  if (raw === undefined || raw === '') return def;
  if (typeof raw !== 'string' || !INT_RE.test(raw)) throw Errors.invalidParams(`${name} 必须为整数`);
  const n = Number(raw);
  if (n < min || n > max) throw Errors.invalidParams(`${name} 超出允许范围 ${min}-${max}`);
  return n;
}

class BooksService {
  constructor(repo) {
    this.repo = repo;
  }

  list(query) {
    const category = query.category === undefined || query.category === '' ? 'all' : String(query.category);
    if (category !== 'all' && !CATEGORIES.includes(category)) throw Errors.invalidParams('category 取值非法');
    const available = query.available === undefined || query.available === '' ? 'all' : String(query.available);
    if (!['all', 'true', 'false'].includes(available)) throw Errors.invalidParams('available 必须为 true|false|all');
    const page = parseIntParam(query.page, 'page', 1, 1, 1e9);
    const pageSize = parseIntParam(query.page_size, 'page_size', 10, 1, 50);
    const q = query.q === undefined ? '' : String(query.q);
    const all = this.repo.findAll({ category, q, available });
    const total = all.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    return { items: all.slice(start, start + pageSize), page, page_size: pageSize, total, total_pages: totalPages };
  }

  get(id) {
    const b = this.repo.findById(id);
    if (!b) throw Errors.notFound('图书不存在');
    return b;
  }

  create(body) {
    const data = normalizeCreate(body);
    const now = new Date().toISOString();
    const book = {
      id: this.repo.nextId(),
      title: data.title,
      author: data.author,
      category: data.category,
      total_copies: data.total_copies,
      available_copies: data.total_copies,
      version: 1,
      created_at: now,
      updated_at: now,
    };
    return this.repo.insert(book);
  }

  patch(id, body) {
    const patch = normalizePatch(body);
    if (!this.repo.findById(id)) throw Errors.notFound('图书不存在');
    const res = this.repo.updateWithVersion(id, body.version, patch);
    if (res.status === 'not_found') throw Errors.notFound('图书不存在');
    if (res.status === 'conflict') throw Errors.versionConflict('version 不匹配，请刷新后重试');
    return res.item;
  }
}

module.exports = { BooksService, parseIntParam };
