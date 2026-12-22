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

let connectionPromise = null;

export async function connectDB(uri) {
  if (!uri) {
    console.warn('[db] MONGODB_URI is not set; starting without a database connection.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose
      .connect(uri)
      .then((conn) => {
        console.log('[db] Connected to MongoDB.');
        return conn;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  await connectionPromise;
  return true;
}
