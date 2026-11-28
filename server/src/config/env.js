import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

export const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: process.env.DB_PATH || path.join(ROOT_DIR, 'server', 'data', 'mandi-khata.sqlite'),
  clientDistPath: path.join(ROOT_DIR, 'client', 'dist'),
  rootDir: ROOT_DIR,
};

