const { getCollection, getRawCollection } = require('../config/db');
const { fixedChunk } = require('./chunking');
const { embedBatch } = require('./embedding');

async function ingestFromDB() {
  const rawCollection = getRawCollection();
  const collection = getCollection();

  // 1. Fetch all raw documents
  const rawDocs = await rawCollection.find({}).toArray();

  if (!rawDocs.length)
    throw new Error('No documents found in raw_documents collection');

  const results = [];

  for (const doc of rawDocs) {
    const text = doc.content;
    const fileName = doc.title || doc._id.toString();

    if (!text || text.trim().length === 0) continue;

    // 2. Chunk
    const chunks = fixedChunk(text);

    // 3. Embed in batches
    const BATCH = 96;
    const vectors = [];

    for (let i = 0; i < chunks.length; i += BATCH) {
      const batch = chunks.slice(i, i + BATCH);
      const vecs = await embedBatch(batch);
      vectors.push(...vecs);
    }

    // 4. Delete old chunks for this doc
    await collection.deleteMany({ fileName });

    // 5. Insert new chunks
    const docs = chunks.map((chunkText, i) => ({
      fileName,
      chunkIdx: i,
      text: chunkText,
      embedding: vectors[i],
      createdAt: new Date(),
      source: 'db',
    }));

    await collection.insertMany(docs);

    results.push({ title: fileName, chunks: chunks.length });
  }

  return results;
}

module.exports = {
  ingestFromDB,
};
