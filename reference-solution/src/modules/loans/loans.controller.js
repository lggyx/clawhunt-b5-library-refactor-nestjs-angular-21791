'use strict';

// Controller 层（Nest.js 风格）：借阅与统计端点
function createLoansController(service) {
  return {
    list(req) {
      return { status: 200, body: service.list(req.query || {}) };
    },
    borrow(req) {
      return { status: 201, body: { item: service.borrow(req.body) } };
    },
    returnLoan(req) {
      return { status: 200, body: { item: service.returnLoan(req.params.id, req.body) } };
    },
    stats() {
      return { status: 200, body: service.stats() };
    },
  };
}

module.exports = { createLoansController };
