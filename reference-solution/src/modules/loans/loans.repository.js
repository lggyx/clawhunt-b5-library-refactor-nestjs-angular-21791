'use strict';

// Repository 层：借阅记录数据读写
class LoansRepository {
  constructor(store) {
    this.store = store;
  }

  nextId() {
    this.store.loanSeq += 1;
    return 'L-' + this.store.loanSeq;
  }

  findById(id) {
    const l = this.store.loans.find((x) => x.id === id);
    return l ? { ...l } : null;
  }

  findAll({ status, member_id }) {
    return this.store.loans
      .filter((l) => status === 'all' || l.status === status)
      .filter((l) => !member_id || l.member_id === member_id)
      .slice()
      .sort((a, b) => {
        if (a.borrowed_at !== b.borrowed_at) return a.borrowed_at < b.borrowed_at ? 1 : -1;
        return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
      })
      .map((l) => ({ ...l }));
  }

  insert(loan) {
    this.store.loans.push({ ...loan });
    return { ...loan };
  }

  countActiveByMember(memberId) {
    return this.store.loans.filter((l) => l.member_id === memberId && l.status === 'active').length;
  }

  hasActiveLoan(memberId, bookId) {
    return this.store.loans.some((l) => l.member_id === memberId && l.book_id === bookId && l.status === 'active');
  }

  // 状态原子迁移：仅当当前状态等于 from 时写入（并发还书时第二个请求返回 transition）
  transition(id, from, patch) {
    const idx = this.store.loans.findIndex((x) => x.id === id);
    if (idx === -1) return { status: 'not_found' };
    const cur = this.store.loans[idx];
    if (cur.status !== from) return { status: 'invalid_transition' };
    const next = { ...cur, ...patch, version: cur.version + 1 };
    this.store.loans[idx] = next;
    return { status: 'ok', item: { ...next } };
  }
}

module.exports = { LoansRepository };
