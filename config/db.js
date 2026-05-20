const { MongoClient } = require('mongodb');

let mongo, collection, rawCollection;

async function connectMongo() {
  const client = new MongoClient(process.env.MONGO_URI);
  await client.connect();

  mongo = client.db(process.env.DB_NAME);
  collection = mongo.collection(process.env.COLLECTION_NAME);
  rawCollection = mongo.collection(process.env.RAW_COLLECTION_NAME);

  console.log('✅ MongoDB connected');

  return { mongo, collection };
}

function getCollection() {
  if (!collection) throw new Error('Database not connected');

  return collection;
}

function getRawCollection() {
  if (!rawCollection) throw new Error('Database not connected');
  return rawCollection;
}

module.exports = {
  connectMongo,
  getCollection,
  getRawCollection,
};
