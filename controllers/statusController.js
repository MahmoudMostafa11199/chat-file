const { getCollection } = require('../config/db');

// Extract text from uploaded file
async function getStatus(req, res) {
  try {
    const collection = getCollection();
    const count = await collection.countDocuments();
    const files = await collection.distinct('fileName');
    res.json({ connected: true, totalChunks: count, files });

    //
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  getStatus,
};
