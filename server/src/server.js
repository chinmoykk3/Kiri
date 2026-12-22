import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';

const port = Number(process.env.PORT) || 5000;

async function start() {
  await connectDB(process.env.MONGODB_URI);

  const app = createApp();
  app.listen(port, () => {
    console.log(`[server] Listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
