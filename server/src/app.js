import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { config } from './config/env.js';
import { getDb as defaultGetDb } from './database/db.js';
import { errorHandler, requestLogger } from './middleware/errorHandler.js';
import { createAssistantRouter } from './routes/assistantRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createInventoryRouter } from './routes/inventoryRoutes.js';
import { createPartyRouter } from './routes/partyRoutes.js';
import { createTransactionRouter } from './routes/transactionRoutes.js';

export function createApp({ getDb = defaultGetDb } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  app.use('/api', createDashboardRouter(getDb));
  app.use('/api/assistant', createAssistantRouter(getDb));
  app.use('/api/commodities', createInventoryRouter(getDb));
  app.use('/api/parties', createPartyRouter(getDb));
  app.use('/api/transactions', createTransactionRouter(getDb));

  // Serve built React frontend when available (production & Docker)
  if (fs.existsSync(config.clientDistPath)) {
    app.use(express.static(config.clientDistPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(path.join(config.clientDistPath, 'index.html'));
    });
  }

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
  });

  app.use(errorHandler);
  return app;
}

