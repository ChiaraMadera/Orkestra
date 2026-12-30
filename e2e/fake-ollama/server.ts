/**
 * Minimal fake Ollama for e2e tests. Implements only what the Orkestra backend uses
 * (see backend OllamaClient): GET /api/tags and POST /api/generate (stream true/false).
 * Uses node:http only; run with `node --experimental-strip-types`.
 */
import http from 'node:http';

const PORT = Number(process.env['FAKE_OLLAMA_PORT'] ?? 11500);
const TOKEN_DELAY_MS = Number(process.env['FAKE_OLLAMA_TOKEN_DELAY_MS'] ?? 40);
const MODELS = ['fake-model:1b', 'fake-model:3b'];
const DEFAULT_MODEL = MODELS[0] as string;
const TOKENS = ['This ', 'is ', 'a ', 'deterministic ', 'fake ', 'Ollama ', 'response.'];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function log(message: string): void {
  console.log(`[fake-ollama] ${new Date().toISOString()} ${message}`);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function handleGenerate(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  let body: { model?: unknown; stream?: unknown } = {};
  try {
    body = JSON.parse(await readBody(req) || '{}') as typeof body;
  } catch {
    sendJson(res, 400, { error: 'invalid JSON body' });
    return;
  }
  const model = typeof body.model === 'string' && body.model !== '' ? body.model : DEFAULT_MODEL;
  const createdAt = new Date().toISOString();

  if (body.stream === false) {
    sendJson(res, 200, { model, created_at: createdAt, response: TOKENS.join(''), done: true });
    return;
  }

  let closed = false;
  res.on('close', () => {
    closed = true;
  });
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
  for (const token of TOKENS) {
    if (closed) return;
    res.write(`${JSON.stringify({ model, created_at: createdAt, response: token, done: false })}\n`);
    await sleep(TOKEN_DELAY_MS);
  }
  if (closed) return;
  res.end(`${JSON.stringify({ model, created_at: createdAt, response: '', done: true })}\n`);
}

const server = http.createServer((req, res) => {
  const path = (req.url ?? '').split('?')[0];
  log(`${req.method} ${path}`);
  if (req.method === 'GET' && path === '/api/tags') {
    sendJson(res, 200, { models: MODELS.map((name) => ({ name })) });
  } else if (req.method === 'POST' && path === '/api/generate') {
    handleGenerate(req, res).catch((error: unknown) => {
      log(`generate failed: ${String(error)}`);
      res.destroy();
    });
  } else {
    sendJson(res, 404, { error: 'not found' });
  }
});

server.listen(PORT, '0.0.0.0', () => log(`listening on 0.0.0.0:${PORT}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
