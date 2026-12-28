'use strict';

const { Errors } = require('../errors');

const LOAN_LIMIT = 3;
const LOAN_DAYS = 14;
const FINE_PER_DAY_CENTS = 50;
const DAY_MS = 86400000;

function parseIsoTime(raw, field) {
  if (raw === undefined || raw === null) return new Date();
  if (typeof raw !== 'string' || Number.isNaN(Date.parse(raw))) {
    throw Errors.validation(`${field} 必须为合法 ISO 时间字符串`);
  }
  return new Date(raw);
}

function normalizeBorrow(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Errors.validation('请求体必须为 JSON 对象');
  if (typeof body.book_id !== 'string' || !body.book_id.trim()) throw Errors.validation('book_id 必填');
  if (typeof body.member_id !== 'string' || !body.member_id.trim()) throw Errors.validation('member_id 必填');
  const borrowedAt = parseIsoTime(body.borrowed_at, 'borrowed_at');
  return { book_id: body.book_id.trim(), member_id: body.member_id.trim(), borrowedAt };
}

function normalizeReturn(body) {
  const b = body || {};
  if (typeof b !== 'object' || Array.isArray(b)) throw Errors.validation('请求体必须为 JSON 对象');
  const returnedAt = parseIsoTime(b.returned_at, 'returned_at');
  return { returnedAt };
}

function dueDateOf(borrowedAt) {
  return new Date(borrowedAt.getTime() + LOAN_DAYS * DAY_MS);
}

// 逾期天数按向上取整；未逾期返回 0
function fineFor(returnedAt, dueDate) {
  const lateMs = returnedAt.getTime() - dueDate.getTime();
  if (lateMs <= 0) return 0;
  return Math.ceil(lateMs / DAY_MS) * FINE_PER_DAY_CENTS;
}

module.exports = { LOAN_LIMIT, LOAN_DAYS, FINE_PER_DAY_CENTS, normalizeBorrow, normalizeReturn, dueDateOf, fineFor };
