const { embedBatch } = require('../services/embedding');
const { getCollection } = require('../config/db');
const OpenAI = require('openai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Embed a batch of texts
async function queryDocuments(req, res) {
  const { question, fileName } = req.body;

  if (!question) return res.status(400).json({ error: 'No question provided' });

  // Set SSE headers immediately so the frontend always reads a stream
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (payload) =>
    res.write(`data: ${JSON.stringify(payload)}\n\n`);

  try {
    const collection = getCollection();

    // 1. Embed question
    const [qVec] = await embedBatch([question]);

    // 2. Atlas Vector Search — no filter field (simpler index, no pre-filter needed)
    let results = await collection
      .aggregate([
        {
          $vectorSearch: {
            index: 'vector_index',
            path: 'embedding',
            queryVector: qVec,
            numCandidates: 100,
            limit: 6,
          },
        },
        {
          $project: {
            text: 1,
            fileName: 1,
          },
        },
      ])
      .toArray();

    // Filter by fileName in JS (avoids needing a filter index)
    if (fileName) {
      results = results.filter((r) => r.fileName === fileName);
    }

    if (!results.length) {
      sendEvent({ token: "I couldn't find relevant content in the document." });
      sendEvent({ done: true, sources: [] });
      return res.end();
    }

    const context = results
      .map((r, i) => `[${i + 1}] ${r.text}`)
      .join('\n\n---\n\n');

    // 3. Stream GPT answer
    const stream = await openai.chat.completions.create({
      model: process.env.CHAT_MODEL,
      stream: true,
      temperature: 0,
      messages: [
        {
          role: 'system',
          content:
            'You are a precise document assistant. Answer ONLY using the provided context. ' +
            'If the answer is not in the context, say: "I couldn\'t find that in the document." ' +
            'Be concise and direct.',
        },
        {
          role: 'user',
          content: `Context:\n${context}\n\nQuestion: ${question}`,
        },
      ],
    });

    // Stream tokens to client
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) sendEvent({ token: delta });
    }

    // Send sources after stream ends
    sendEvent({ done: true });
    res.end();

    //
  } catch (e) {
    console.error(e);
    // Send error via SSE so frontend always gets a stream response
    try {
      sendEvent({ token: `⚠️ Server error: ${e.message}` });
      sendEvent({ done: true });
      res.end();
    } catch {
      res.end();
    }
  }
}

module.exports = {
  queryDocuments,
};
