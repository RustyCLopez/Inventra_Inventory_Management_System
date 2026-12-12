const mongoose = require('mongoose');
async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000, maxPoolSize: 10, minPoolSize: 0 });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    await mongoose.disconnect();
    throw new Error(
      'Stock movements require a MongoDB replica set. Use MongoDB Atlas or npm run local.'
    );
  }
}
module.exports = { connectDatabase };
