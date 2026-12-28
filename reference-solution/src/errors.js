'use strict';

class AppError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const Errors = {
  validation: (msg) => new AppError('VALIDATION_ERROR', msg || '参数校验失败', 422),
  invalidParams: (msg) => new AppError('INVALID_PARAMS', msg || '查询参数不合法', 422),
  invalidTransition: (msg) => new AppError('INVALID_TRANSITION', msg || '非法的状态流转', 422),
  notFound: (msg) => new AppError('NOT_FOUND', msg || '资源不存在', 404),
  versionConflict: (msg) => new AppError('VERSION_CONFLICT', msg || '版本冲突，请刷新后重试', 409),
  bookUnavailable: (msg) => new AppError('BOOK_UNAVAILABLE', msg || '图书已无可借库存', 409),
  duplicateLoan: (msg) => new AppError('DUPLICATE_LOAN', msg || '该读者已借阅此书且未归还', 409),
  loanLimit: (msg) => new AppError('LOAN_LIMIT_EXCEEDED', msg || '该读者进行中的借阅已达上限 3 本', 422),
  internal: (msg) => new AppError('INTERNAL_ERROR', msg || '服务内部错误', 500),
};

function errorBody(code, message) {
  return { error: { code, message } };
}

module.exports = { AppError, Errors, errorBody };
