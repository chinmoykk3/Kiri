import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { startExpiryJob } from './jobs/expireReservations.js';

const port = Number(process.env.PORT) || 5000;

async function start() {
  const connected = await connectDB(process.env.MONGODB_URI);

  if (connected) {
    startExpiryJob(30_000);
    console.log('[expiry-job] Running every 30s.');
  }

  const app = createApp();
  app.listen(port, () => {
    console.log(`[server] Listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
