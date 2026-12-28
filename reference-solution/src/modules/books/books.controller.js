'use strict';

// Controller 层（Nest.js 风格）：只做参数转发与响应状态码，业务规则在 service/domain
function createBooksController(service) {
  return {
    list(req) {
      return { status: 200, body: service.list(req.query || {}) };
    },
    get(req) {
      return { status: 200, body: { item: service.get(req.params.id) } };
    },
    create(req) {
      return { status: 201, body: { item: service.create(req.body) } };
    },
    patch(req) {
      return { status: 200, body: { item: service.patch(req.params.id, req.body) } };
    },
  };
}

module.exports = { createBooksController };
