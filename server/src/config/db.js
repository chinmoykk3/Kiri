import mongoose from 'mongoose';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDbState() {
  return READY_STATES[mongoose.connection.readyState] ?? 'unknown';
}

export async function connectDB(uri) {
  if (!uri) {
    console.warn('[db] MONGODB_URI is not set; starting without a database connection.');
    return false;
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log('[db] Connected to MongoDB.');
  return true;
}
