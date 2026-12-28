'use strict';

// Repository 层：只负责数据读写（内存实现，可替换为 ORM/数据库）
class BooksRepository {
  constructor(store) {
    this.store = store;
  }

  nextId() {
    this.store.bookSeq += 1;
    return 'B-' + this.store.bookSeq;
  }

  findById(id) {
    const b = this.store.books.find((x) => x.id === id);
    return b ? { ...b } : null;
  }

  findAll({ category, q, available }) {
    const needle = (q || '').toLowerCase();
    return this.store.books
      .filter((b) => category === 'all' || b.category === category)
      .filter((b) => available === 'all' || (available === 'true' ? b.available_copies > 0 : b.available_copies === 0))
      .filter((b) => !needle || b.title.toLowerCase().includes(needle) || b.author.toLowerCase().includes(needle))
      .slice()
      .sort((a, b) => {
        if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
        return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
      })
      .map((b) => ({ ...b }));
  }

  insert(book) {
    this.store.books.push({ ...book });
    return { ...book };
  }

  updateWithVersion(id, expectedVersion, patch) {
    const idx = this.store.books.findIndex((x) => x.id === id);
    if (idx === -1) return { status: 'not_found' };
    const cur = this.store.books[idx];
    if (cur.version !== expectedVersion) return { status: 'conflict' };
    const next = { ...cur, ...patch, version: cur.version + 1, updated_at: new Date().toISOString() };
    this.store.books[idx] = next;
    return { status: 'ok', item: { ...next } };
  }

  // 库存增减（借书/还书时调用；不改变图书 version）
  adjustAvailable(id, delta) {
    const b = this.store.books.find((x) => x.id === id);
    if (!b) return null;
    b.available_copies += delta;
    return { ...b };
  }
}

module.exports = { BooksRepository };
