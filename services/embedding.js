const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

async function embedBatch(texts) {
  const res = await openai.embeddings.create({
    model: process.env.EMBED_MODEL,
    input: texts,
  });

  return res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

module.exports = {
  embedBatch,
};
