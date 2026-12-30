const mongoose = require('mongoose');

const globalCache = globalThis.__campusdriveMongooseCache || {
  conn: null,
  promise: null,
};
globalThis.__campusdriveMongooseCache = globalCache;

async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing.');
  }

  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  mongoose.set('strictQuery', true);

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 10,
        bufferCommands: false,
      })
      .then((mongooseInstance) => {
        console.log(`[DB] Connected to MongoDB (${mongooseInstance.connection.name})`);
        return mongooseInstance.connection;
      })
      .catch((err) => {
        globalCache.promise = null;
        throw err;
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
}

module.exports = connectDB;
