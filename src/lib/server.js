import express from 'express';
import cors from 'cors';
import LorgSearch from './index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { randomBytes, timingSafeEqual } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read package.json to get version
const packageJson = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8'));

export const MAX_RESULTS_CAP = 10;
export const MAX_QUERY_LENGTH = 2000;

function parseOrigins(value) {
  if (!value) return [];
  return (Array.isArray(value) ? value : String(value).split(','))
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');
}

function tokensMatch(expected, provided) {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(provided));
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Build the Express app.
 *
 * options.token       bearer token required on /search (defaults to LORG_SERVER_TOKEN;
 *                     a random one is generated when neither is set)
 * options.auth        set to false to disable the token check (local use only)
 * options.corsOrigins allowed browser origins (array or comma list; defaults to
 *                     LORG_CORS_ORIGINS; no cross-origin access when empty)
 * options.searcher    LorgSearch-compatible instance (for tests)
 */
export function createApp(apiKey, options = {}) {
  const app = express();
  const authEnabled = options.auth !== false;
  const token = authEnabled
    ? options.token || process.env.LORG_SERVER_TOKEN || randomBytes(24).toString('hex')
    : null;
  const corsOrigins = parseOrigins(options.corsOrigins ?? process.env.LORG_CORS_ORIGINS);

  // Middleware
  if (corsOrigins.length > 0) {
    app.use(cors({ origin: corsOrigins }));
  }
  app.use(express.json({ limit: '32kb' }));

  // Create searcher instance
  const searcher = options.searcher || new LorgSearch(apiKey);

  const requireToken = (req, res, next) => {
    if (!authEnabled) return next();
    const header = req.get('authorization') || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match || !tokensMatch(token, match[1].trim())) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    return next();
  };
  
  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: packageJson.version });
  });
  
  // Search endpoint
  app.post('/search', requireToken, async (req, res) => {
    try {
      const { query, model, maxResults } = req.body || {};
      
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ error: 'Query is required' });
      }
      if (query.length > MAX_QUERY_LENGTH) {
        return res.status(400).json({ error: `Query must be at most ${MAX_QUERY_LENGTH} characters` });
      }
      
      const searchOptions = {};
      if (model) searchOptions.model = String(model);
      if (maxResults) {
        const n = parseInt(maxResults, 10);
        if (Number.isFinite(n) && n > 0) searchOptions.maxResults = Math.min(n, MAX_RESULTS_CAP);
      }
      
      const results = await searcher.search(query, searchOptions);
      res.json(results);
    } catch (error) {
      console.error('Search error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return { app, token };
}

function startServer(apiKey, port = 3000, options = {}) {
  const { app, token } = createApp(apiKey, options);
  const generated = token && !options.token && !process.env.LORG_SERVER_TOKEN;
  
  // Start server
  const server = app.listen(port, () => {
    console.log(`Lorg server running on port ${port}`);
    if (!token) {
      console.warn('Warning: authentication is disabled; anyone who can reach this port can run searches.');
    } else if (generated) {
      console.log(`Generated API token (set LORG_SERVER_TOKEN to choose your own): ${token}`);
    }
    console.log(`Health check: http://localhost:${port}/health`);
    console.log(`Search endpoint: http://localhost:${port}/search`);
  });
  
  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
  });
  
  return server;
}

export default startServer;