'use strict';

const express = require('express');
const fs = require('fs');
const { createDataStore } = require('./data-store');
const { BooksRepository } = require('./modules/books/books.repository');
const { BooksService } = require('./modules/books/books.service');
const { createBooksController } = require('./modules/books/books.controller');
const { LoansRepository } = require('./modules/loans/loans.repository');
const { LoansService } = require('./modules/loans/loans.service');
const { createLoansController } = require('./modules/loans/loans.controller');
const { AppError, errorBody } = require('./errors');

function wrap(handler) {
  return (req, res, next) => {
    try {
      const out = handler(req);
      res.status(out.status).json(out.body);
    } catch (e) {
      next(e);
    }
  };
}

function createApp(seedPath) {
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const store = createDataStore(seed);
  const booksRepo = new BooksRepository(store);
  const loansRepo = new LoansRepository(store);
  const booksController = createBooksController(new BooksService(booksRepo));
  const loansController = createLoansController(new LoansService(loansRepo, booksRepo));

  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));
  app.get('/api/books', wrap(booksController.list));
  app.post('/api/books', wrap(booksController.create));
  app.get('/api/books/:id', wrap(booksController.get));
  app.patch('/api/books/:id', wrap(booksController.patch));
  app.get('/api/loans', wrap(loansController.list));
  app.post('/api/loans', wrap(loansController.borrow));
  app.post('/api/loans/:id/return', wrap(loansController.returnLoan));
  app.get('/api/stats', wrap(loansController.stats));

  app.use((req, res) => res.status(404).json(errorBody('NOT_FOUND', '接口不存在')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof AppError) return res.status(err.status).json(errorBody(err.code, err.message));
    if (err && err.type === 'entity.parse.failed') return res.status(400).json(errorBody('VALIDATION_ERROR', '请求体不是合法 JSON'));
    return res.status(500).json(errorBody('INTERNAL_ERROR', '服务内部错误'));
  });

  return app;
}

module.exports = { createApp };
