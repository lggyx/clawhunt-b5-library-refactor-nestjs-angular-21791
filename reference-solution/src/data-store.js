'use strict';

// 内存数据仓库：启动时加载 seed，每次重启重置（生产可替换为数据库实现）
function createDataStore(seed) {
  return {
    books: seed.books.map((b) => ({ ...b })),
    loans: seed.loans.map((l) => ({ ...l })),
    bookSeq: seed.books.reduce((m, b) => Math.max(m, Number(String(b.id).replace(/^B-/, '')) || 0), 2000),
    loanSeq: seed.loans.reduce((m, l) => Math.max(m, Number(String(l.id).replace(/^L-/, '')) || 0), 3000),
  };
}

module.exports = { createDataStore };
