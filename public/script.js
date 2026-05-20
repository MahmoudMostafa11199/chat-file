'use strict';

const API = 'http://localhost:3000';

// ── State ─────────────────────────────────────────────────────────────────────
let currentFile = null;
let activeFile = null;

// ── DOM ───────────────────────────────────────────────────────────────────────
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const dzInner = document.getElementById('dz-inner');
const indexBtn = document.getElementById('index-btn');
const indexBtnText = document.getElementById('index-btn-text');
const dbBtn = document.getElementById('db-btn');
const dbBtnText = document.getElementById('db-btn-text');
const chatTitle = document.getElementById('chat-title');
const messagesEl = document.getElementById('messages');
const emptyState = document.getElementById('empty-state');
const questionInput = document.getElementById('question');
const sendBtn = document.getElementById('send-btn');
const filesSection = document.getElementById('files-section');
const filesList = document.getElementById('files-list');

// ── File upload ───────────────────────────────────────────────────────────────
dropzone.addEventListener('click', () => fileInput.click());

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('drag-over');
});

dropzone.addEventListener('dragleave', () =>
  dropzone.classList.remove('drag-over'),
);

dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('drag-over');
  setFile(e.dataTransfer.files[0]);
});

fileInput.addEventListener('change', () => setFile(fileInput.files[0]));

function setFile(file) {
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['txt', 'pdf'].includes(ext)) {
    alert('Only TXT and PDF files are supported.');
    return;
  }
  currentFile = file;
  dzInner.innerHTML = `
    <span class="dz-icon">📄</span>
    <span class="dz-filename">${file.name}</span>
    <span class="dz-sub">${(file.size / 1024).toFixed(1)} KB</span>
  `;
  indexBtn.disabled = false;
}

// ── File ingest ─────────────────────────────────────────────────────────────────────
indexBtn.addEventListener('click', async () => {
  if (!currentFile || indexBtn.disabled) return;

  indexBtn.disabled = true;
  indexBtn.classList.add('loading');
  indexBtnText.textContent = 'Uploading…';

  try {
    const fd = new FormData();
    fd.append('file', currentFile);

    const res = await fetch(`${API}/ingest`, { method: 'POST', body: fd });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Ingestion failed');

    // Update chat
    activeFile = data.file;
    chatTitle.textContent = data.file;
    if (emptyState) emptyState.remove();
    questionInput.disabled = false;
    sendBtn.disabled = false;
    questionInput.focus();

    indexBtnText.textContent = 'Re-index';
    indexBtn.disabled = false;
    indexBtn.classList.remove('loading');

    appendMessage(
      'assistant',
      `Indexed <strong>${data.file}</strong> — ${data.chunks} chunks of ${data.chunkSize} chars stored in MongoDB Atlas.`,
    );

    // Refresh files list
    loadFilesList();
  } catch (e) {
    indexBtnText.textContent = 'Embed & Index';
    indexBtn.disabled = false;
    indexBtn.classList.remove('loading');
    appendMessage('assistant', `⚠️ ${e.message}`, true);
  }
});

// ── DB ingest (Bonus) ─────────────────────────────────────────────────────────
dbBtn.addEventListener('click', async () => {
  if (dbBtn.disabled) return;

  dbBtn.disabled = true;
  dbBtn.classList.add('loading');
  dbBtnText.textContent = 'Indexing from DB…';

  try {
    const res = await fetch(`${API}/ingest-db`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'DB ingestion failed');

    emptyState?.remove();

    // Build success message
    const detailLines = data.details
      .map((d) => `• <strong>${d.title}</strong> → ${d.chunks} chunks`)
      .join('<br/>');

    appendMessage(
      'assistant',
      `✅ Indexed <strong>${data.docs}</strong> document(s) from MongoDB —
       <strong>${data.chunks}</strong> total chunks stored.<br/><br/>${detailLines}`,
    );

    // Auto-select first doc from DB so user can chat right away
    if (data.details.length > 0) {
      activeFile = data.details[0].title;
      chatTitle.textContent = activeFile;
      questionInput.disabled = false;
      sendBtn.disabled = false;
      questionInput.focus();
    }

    loadFilesList();
  } catch (e) {
    appendMessage('assistant', `⚠️ ${e.message}`, true);
  } finally {
    dbBtnText.textContent = 'Index from MongoDB';
    dbBtn.disabled = false;
    dbBtn.classList.remove('loading');
  }
});

// ── Files list ────────────────────────────────────────────────────────────────
async function loadFilesList() {
  try {
    const res = await fetch(`${API}/status`);
    const data = await res.json();
    if (!data.files?.length) return;

    filesSection.hidden = false;
    filesList.innerHTML = data.files
      .map(
        (f) => `
      <div class="file-chip ${f === activeFile ? 'active' : ''}" data-file="${f}">
        <span>📄</span>
        <span>${f}</span>
      </div>
    `,
      )
      .join('');

    filesList.querySelectorAll('.file-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeFile = chip.dataset.file;
        chatTitle.textContent = activeFile;
        filesList
          .querySelectorAll('.file-chip')
          .forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        questionInput.disabled = false;
        sendBtn.disabled = false;
        emptyState?.remove();
      });
    });
  } catch {
    /* server not ready yet */
  }
}

// Load files on startup
loadFilesList();

// ── Query ─────────────────────────────────────────────────────────────────────
sendBtn.addEventListener('click', handleQuery);
questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') handleQuery();
});

async function handleQuery() {
  const q = questionInput.value.trim();
  if (!q) return;

  questionInput.value = '';
  questionInput.disabled = true;
  sendBtn.disabled = true;

  appendMessage('user', escHtml(q));
  const thinkingEl = appendThinking();

  try {
    const res = await fetch(`${API}/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, fileName: activeFile }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Query failed');
    }

    thinkingEl.remove();
    const { bubbleEl } = appendStreamMessage();

    // Read SSE stream
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let answer = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        try {
          const payload = JSON.parse(line.slice(6));

          if (payload.token) {
            answer += payload.token;
            bubbleEl.innerHTML = mdToHtml(answer);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          }
        } catch {
          /* partial JSON */
        }
      }
    }
  } catch (e) {
    try {
      thinkingEl.remove();
    } catch {}
    appendMessage('assistant', `⚠️ ${e.message}`, true);
  } finally {
    questionInput.disabled = false;
    sendBtn.disabled = false;
    questionInput.focus();
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}

// ── Message helpers ───────────────────────────────────────────────────────────
function appendMessage(role, html, isError = false) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.innerHTML = `
    <div class="msg-avatar">${role === 'user' ? 'you' : '⬡'}</div>
    <div class="msg-body">
      <div class="msg-bubble${isError ? ' error' : ''}">${html}</div>
    </div>
  `;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function appendThinking() {
  const div = document.createElement('div');
  div.className = 'msg assistant thinking';
  div.innerHTML = `
    <div class="msg-avatar">⬡</div>
    <div class="msg-body">
      <div class="msg-bubble">
        <div class="dot-pulse"></div>
        <div class="dot-pulse"></div>
        <div class="dot-pulse"></div>
      </div>
    </div>
  `;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function appendStreamMessage() {
  const div = document.createElement('div');
  div.className = 'msg assistant';
  div.innerHTML = `
    <div class="msg-avatar">⬡</div>
    <div class="msg-body">
      <div class="msg-bubble" id="stream-bubble-${Date.now()}"></div>
    </div>
  `;
  messagesEl.appendChild(div);

  return { bubbleEl: div.querySelector('.msg-bubble') };
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function mdToHtml(text) {
  return escHtml(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br/>');
}

function escHtml(t) {
  return String(t)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
