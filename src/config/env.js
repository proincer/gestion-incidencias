import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const rawPort = process.env.PORT?.trim();
export const PORT = rawPort ? Number(rawPort) : 3000;

const rawDbPath = process.env.DB_PATH?.trim() || './data/incidencias.db';
export const DB_PATH =
  rawDbPath === ':memory:'
    ? ':memory:'
    : path.isAbsolute(rawDbPath)
      ? rawDbPath
      : path.resolve(PROJECT_ROOT, rawDbPath);
