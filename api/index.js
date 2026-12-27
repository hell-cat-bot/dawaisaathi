import { handleApiRequest } from '../server/app.js';
import { forwardAgentRuntime } from '../server/sarvam.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key, X-Dawa-Tool-Secret');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const ip = String(req.headers['x-forwarded-for'] || '127.0.0.1').split(',')[0].trim();
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  try {
    if (url.pathname.startsWith('/api/sarvam-runtime/')) {
      const out = await forwardAgentRuntime(`${url.pathname.replace(/^\/api\/sarvam-runtime\/?/, '')}${url.search}`);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(out.status).send(out.text);
    }
    const result = await handleApiRequest(req.method || 'GET', url.pathname, body, ip, req.headers);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(result.status).json(result.data);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
