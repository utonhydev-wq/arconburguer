import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import extrairPromocaoHandler from './api/extrair-promocao.ts';
import extrairCardapioHandler from './api/extrair-cardapio.ts';
import chatAtendenteHandler from './api/chat-atendente.ts';
import recuperarPinHandler from './api/recuperar-pin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');

  // Mount serverless-compatible API routes with strict JSON size caps
  app.all(
    '/api/extrair-promocao',
    express.json({ limit: '1mb' }),
    (req, res) => {
      void extrairPromocaoHandler(req, res);
    }
  );
  app.all(
    '/api/extrair-cardapio',
    express.json({ limit: '1mb' }),
    (req, res) => {
      void extrairCardapioHandler(req, res);
    }
  );
  app.all(
    '/api/chat-atendente',
    express.json({ limit: '64kb' }),
    (req, res) => {
      void chatAtendenteHandler(req, res);
    }
  );
  app.all(
    '/api/recuperar-pin',
    express.json({ limit: '16kb' }),
    (req, res) => {
      void recuperarPinHandler(req, res);
    }
  );

  // Explicit 404 for unknown API routes so SPA fallback never masks missing endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arcon Burguer server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
