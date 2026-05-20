function fixedChunk(text, size = process.env.CHUNK_SIZE) {
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const chunks = [];
  const words = text.split(/\s+/);
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= size) {
      current = candidate;
    } else {
      if (current.trim().length > 20) chunks.push(current.trim());
      current = word;
    }
  }

  if (current.trim().length > 20) chunks.push(current.trim());

  return chunks;
}

module.exports = {
  fixedChunk,
};
