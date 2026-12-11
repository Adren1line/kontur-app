'use strict';
/** server/lib/store.js — opens the storage: SQLite when node:sqlite exists (Node >= 22.5), else the JSONL journal; KONTUR_STORE=jsonl forces the journal. */
function openStore(dir, kind = process.env.KONTUR_STORE || 'auto') {
  if (kind !== 'jsonl') {
    try {
      const { SqliteStore } = require('./store-sqlite.js');
      return new SqliteStore(dir);
    } catch (e) {
      if (kind === 'sqlite') throw e;
    }
  }
  return new (require('./store-jsonl.js').JsonlStore)(dir);
}
module.exports = { openStore };
