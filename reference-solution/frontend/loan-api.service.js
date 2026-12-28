'use strict';

// Angular 风格 API service：封装 fetch 调用并把统一错误体解包为 {code, message}
class LoanApiService {
  constructor(baseUrl) {
    this.baseUrl = baseUrl || '';
  }

  async _request(method, path, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(this.baseUrl + path, opts);
    let json = null;
    try { json = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = (json && json.error) || { code: 'HTTP_' + res.status, message: 'request failed' };
      const e = new Error(err.message || 'request failed');
      e.code = err.code;
      throw e;
    }
    return json;
  }

  listBooks(params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString();
    return this._request('GET', '/api/books' + (qs ? '?' + qs : ''));
  }

  listLoans(params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '')).toString();
    return this._request('GET', '/api/loans' + (qs ? '?' + qs : ''));
  }

  borrow(payload) {
    return this._request('POST', '/api/loans', payload);
  }

  returnLoan(id, payload) {
    return this._request('POST', '/api/loans/' + encodeURIComponent(id) + '/return', payload || {});
  }
}

module.exports = { LoanApiService };
