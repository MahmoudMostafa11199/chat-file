const { ingestFromDB } = require('../services/dbIngest');

async function dbIngestController(req, res) {
  try {
    const results = await ingestFromDB();

    const totalChunks = results.reduce((sum, r) => sum + r.chunks, 0);

    res.json({
      ok: true,
      docs: results.length,
      chunks: totalChunks,
      details: results,
    });

    //
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}

module.exports = {
  dbIngestController,
};
