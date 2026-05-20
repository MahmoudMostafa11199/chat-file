const fs = require('fs');
const { extractText } = require('../services/fileParser');
const { fixedChunk } = require('../services/chunking');
const { embedBatch } = require('../services/embedding');
const { getCollection } = require('../config/db');

// Fixed-size chunking
async function ingestFile(req, res) {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    const text = await extractText(req.file.path, req.file.originalname);
    fs.unlinkSync(req.file.path); // cleanup temp file

    const chunks = fixedChunk(text, process.env.CHUNK_SIZE);

    const BATCH = 96;
    const vectors = [];

    for (let i = 0; i < chunks.length; i += BATCH) {
      const batch = chunks.slice(i, i + BATCH);
      const vecs = await embedBatch(batch);
      vectors.push(...vecs);
    }

    // Delete old docs for this file
    const collection = getCollection();
    await collection.deleteMany({ fileName: req.file.originalname });

    // Insert all chunks
    const docs = chunks.map((text, i) => ({
      fileName: req.file.originalname,
      chunkIdx: i,
      text,
      embedding: vectors[i],
      createdAt: new Date(),
    }));

    await collection.insertMany(docs);

    res.json({
      ok: true,
      file: req.file.originalname,
      chunks: chunks.length,
      chunkSize: process.env.CHUNK_SIZE,
    });

    //
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}

module.exports = {
  ingestFile,
};
