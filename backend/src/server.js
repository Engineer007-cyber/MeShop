import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { initCache } from './config/cache.js';
import { Category, Product, User } from './models/index.js';
import { createApp } from './app.js';

async function start() {
  await connectDB();
  await initCache();

  // Development convenience: an empty database is seeded with demo data.
  if (!env.isProd && (await Product.estimatedDocumentCount()) === 0) {
    const { seed } = await import('./seed/seed.js');
    await seed();
  }

  // Hosted demo (SEED_DEMO=true): fills a completely empty database once, never touches existing data.
  if (env.isProd && env.seedDemo) {
    const counts = await Promise.all([Product, Category, User].map((M) => M.estimatedDocumentCount()));
    if (counts.every((n) => n === 0)) {
      const { seed } = await import('./seed/seed.js');
      await seed();
    } else if (!(await User.exists({ role: 'admin' }))) {
      console.error('[seed] Données de démo incomplètes (aucun compte admin) : videz la base puis redémarrez.');
    }
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] MeShop API listening on ${env.serverUrl} (${env.nodeEnv})`);
  });
  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `\n[api] Le port ${env.port} est déjà utilisé : l'API MeShop tourne probablement déjà dans un autre terminal.\n` +
          `      Fermez l'autre terminal (ou appuyez sur Ctrl+C dedans), puis relancez la commande.\n`
      );
    } else {
      console.error('[api] Impossible de démarrer le serveur :', err.message);
    }
    await disconnectDB();
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[api] Failed to start:', err);
  process.exit(1);
});
