'use strict';

const { Errors } = require('../errors');

const CATEGORIES = ['fiction', 'tech', 'history'];

function isStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function normalizeCreate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Errors.validation('请求体必须为 JSON 对象');
  if (!isStr(body.title)) throw Errors.validation('title 必填且不能为空');
  const title = body.title.trim();
  if (title.length > 80) throw Errors.validation('title 长度不能超过 80');
  if (!isStr(body.author)) throw Errors.validation('author 必填且不能为空');
  const author = body.author.trim();
  if (author.length > 60) throw Errors.validation('author 长度不能超过 60');
  if (!CATEGORIES.includes(body.category)) throw Errors.validation('category 必须为 fiction|tech|history');
  if (!Number.isInteger(body.total_copies) || body.total_copies < 1 || body.total_copies > 20) {
    throw Errors.validation('total_copies 必须为 1-20 的整数');
  }
  return { title, author, category: body.category, total_copies: body.total_copies };
}

function normalizePatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Errors.validation('请求体必须为 JSON 对象');
  if (!Number.isInteger(body.version)) throw Errors.validation('version 必填且必须为整数');
  const patch = {};
  if (body.title !== undefined) {
    if (!isStr(body.title)) throw Errors.validation('title 不能为空');
    const title = body.title.trim();
    if (title.length > 80) throw Errors.validation('title 长度不能超过 80');
    patch.title = title;
  }
  if (body.author !== undefined) {
    if (!isStr(body.author)) throw Errors.validation('author 不能为空');
    const author = body.author.trim();
    if (author.length > 60) throw Errors.validation('author 长度不能超过 60');
    patch.author = author;
  }
  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) throw Errors.validation('category 必须为 fiction|tech|history');
    patch.category = body.category;
  }
  return patch;
}

module.exports = { CATEGORIES, normalizeCreate, normalizePatch };
