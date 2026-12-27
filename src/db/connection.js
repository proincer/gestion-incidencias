import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { DB_PATH, PROJECT_ROOT } from '../config/env.js';

export function resolveDbPath(dbPath = DB_PATH) {
  const trimmed = typeof dbPath === 'string' ? dbPath.trim() : '';
  if (!trimmed) {
    return DB_PATH;
  }
  if (trimmed === ':memory:') {
    return ':memory:';
  }
  return path.isAbsolute(trimmed) ? trimmed : path.resolve(PROJECT_ROOT, trimmed);
}

export function openDatabase(dbPath = DB_PATH) {
  const target = resolveDbPath(dbPath);

  if (target !== ':memory:') {
    const dir = path.dirname(target);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(target);
  db.pragma('foreign_keys = ON');
  return db;
}
