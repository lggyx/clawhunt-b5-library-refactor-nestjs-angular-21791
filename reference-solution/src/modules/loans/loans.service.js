'use strict';

const { Errors } = require('../../errors');
const { LOAN_LIMIT, normalizeBorrow, normalizeReturn, dueDateOf, fineFor } = require('../../domain/loan');
const { parseIntParam } = require('../books/books.service');

class LoansService {
  constructor(loansRepo, booksRepo) {
    this.loansRepo = loansRepo;
    this.booksRepo = booksRepo;
  }

  list(query) {
    const status = query.status === undefined || query.status === '' ? 'all' : String(query.status);
    if (!['all', 'active', 'returned'].includes(status)) throw Errors.invalidParams('status 取值非法');
    const page = parseIntParam(query.page, 'page', 1, 1, 1e9);
    const pageSize = parseIntParam(query.page_size, 'page_size', 10, 1, 50);
    const memberId = query.member_id === undefined ? '' : String(query.member_id);
    const all = this.loansRepo.findAll({ status, member_id: memberId });
    const total = all.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const start = (page - 1) * pageSize;
    return { items: all.slice(start, start + pageSize), page, page_size: pageSize, total, total_pages: totalPages };
  }

  borrow(body) {
    const { book_id, member_id, borrowedAt } = normalizeBorrow(body);
    const book = this.booksRepo.findById(book_id);
    if (!book) throw Errors.notFound('图书不存在');
    if (book.available_copies <= 0) throw Errors.bookUnavailable();
    if (this.loansRepo.hasActiveLoan(member_id, book_id)) throw Errors.duplicateLoan();
    if (this.loansRepo.countActiveByMember(member_id) >= LOAN_LIMIT) throw Errors.loanLimit();
    const due = dueDateOf(borrowedAt);
    const loan = {
      id: this.loansRepo.nextId(),
      book_id,
      member_id,
      status: 'active',
      borrowed_at: borrowedAt.toISOString(),
      due_date: due.toISOString(),
      returned_at: null,
      fine_cents: 0,
      version: 1,
    };
    const saved = this.loansRepo.insert(loan);
    this.booksRepo.adjustAvailable(book_id, -1);
    return saved;
  }

  returnLoan(id, body) {
    const { returnedAt } = normalizeReturn(body);
    const loan = this.loansRepo.findById(id);
    if (!loan) throw Errors.notFound('借阅记录不存在');
    if (loan.status !== 'active') throw Errors.invalidTransition('该借阅已归还或状态不可归还');
    if (returnedAt.getTime() < Date.parse(loan.borrowed_at)) throw Errors.validation('returned_at 不能早于 borrowed_at');
    const fine = fineFor(returnedAt, new Date(loan.due_date));
    const res = this.loansRepo.transition(id, 'active', {
      status: 'returned',
      returned_at: returnedAt.toISOString(),
      fine_cents: fine,
    });
    if (res.status === 'not_found') throw Errors.notFound('借阅记录不存在');
    if (res.status === 'invalid_transition') throw Errors.invalidTransition('该借阅已归还或状态不可归还');
    this.booksRepo.adjustAvailable(loan.book_id, 1);
    return res.item;
  }

  stats() {
    const books = this.booksRepo.findAll({ category: 'all', q: '', available: 'all' });
    const loans = this.loansRepo.findAll({ status: 'all', member_id: '' });
    const now = Date.now();
    return {
      books_total: books.length,
      copies_total: books.reduce((s, b) => s + b.total_copies, 0),
      copies_available: books.reduce((s, b) => s + b.available_copies, 0),
      loans_active: loans.filter((l) => l.status === 'active').length,
      loans_overdue: loans.filter((l) => l.status === 'active' && Date.parse(l.due_date) < now).length,
      fines_total_cents: loans.reduce((s, l) => s + (l.fine_cents || 0), 0),
    };
  }
}

module.exports = { LoansService };
