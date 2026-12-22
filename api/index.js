import { createApp } from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const app = createApp();

export default async function handler(req, res) {
  await connectDB(process.env.MONGODB_URI);
  return app(req, res);
}
