import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { User } from './models/user.model.js';

async function seedAdmin() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI must be set to run the seed script.');
  }

  const email = (process.env.ADMIN_EMAIL || 'admin@kiri.local').trim().toLowerCase();
  const name = (process.env.ADMIN_NAME || 'Kiri Admin').trim();
  const password =
    process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'ChangeMe123!');

  if (!password) {
    throw new Error('ADMIN_PASSWORD must be set in production.');
  }

  await connectDB(uri);

  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`[seed] Admin already exists: ${email}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({ name, email, passwordHash, role: 'admin' });
  console.log(`[seed] Created admin account: ${email}`);
}

seedAdmin()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
