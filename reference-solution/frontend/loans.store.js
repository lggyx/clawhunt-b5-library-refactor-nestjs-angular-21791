'use strict';

// Angular 风格 store（纯 JS 可测试模块）：借阅列表/借书/还书状态机
// 契约：createLoansStore(api) -> { state, loadLoans(params), setPage(n), borrow(payload), returnLoan(id, payload) }
function createLoansStore(api) {
  const state = { loading: false, error: null, loans: [], page: 1, total: 0 };

  async function run(fn) {
    state.loading = true;
    state.error = null;
    try {
      return await fn();
    } catch (e) {
      state.error = (e && e.code) || 'UNKNOWN_ERROR';
      return null;
    } finally {
      state.loading = false;
    }
  }

  async function loadLoans(params = {}) {
    return run(async () => {
      const res = await api.listLoans({ page: state.page, ...params });
      state.loans = Array.isArray(res.items) ? res.items : [];
      state.page = res.page;
      state.total = res.total;
      return res;
    });
  }

  async function setPage(n) {
    state.page = n;
    return loadLoans();
  }

  async function borrow(payload) {
    return run(async () => {
      const res = await api.borrow(payload);
      await loadLoans();
      return res;
    });
  }

  async function returnLoan(id, payload) {
    return run(async () => {
      const res = await api.returnLoan(id, payload);
      await loadLoans();
      return res;
    });
  }

  return { state, loadLoans, setPage, borrow, returnLoan };
}

module.exports = { createLoansStore };
