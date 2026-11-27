const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const opaqueTitle = /^(?:chat[\s_-]+)?(?:local-)?(?:[0-9a-f]{6,}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

function titleForPrompt(prompt) {
  const withoutQuote = String(prompt || '').replace(/^(?:>[^\n]*(?:\n|$))+/, '').trim() || String(prompt || '');
  let topic = withoutQuote.trim()
    .replace(/^(?:(?:hi|hello|hey)(?: hermes)?[!,.\s]+|please\s+|(?:can|could|would) you\s+|(?:help me|i need (?:help with|to)|i(?:'d| would) like to)\s+)+/i, '')
    .replace(/^(?:tell me about|explain(?: to me)?(?: how to)?|what (?:is|are)|how (?:do i|can i|to)|write(?: me)?(?: an?)?)(?:\s+|$)/i, '')
    .replace(/^(?:(?:écris|rédige)(?:-moi)?\s+(?:un|une)|explique(?:-moi)?(?: comment)?)\s+/i, '')
    .split(/\.(?=\s|$)|[?!\n。！？]/, 1)[0];
  if (!topic.trim()) topic = withoutQuote.trim();
  const words = topic.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu) || [];
  const title = words.slice(0, 6).join(' ').slice(0, 80).replace(/[.\s-]+$/, '');
  if (!title || opaqueTitle.test(title)) return 'New Operator Conversation';
  if (words.length < 3) return 'Conversation about ' + title;
  return title[0].toLocaleUpperCase() + title.slice(1);
}

function createOperatorChats(file) {
  const active = new Set();
  function read() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  // Keep read/modify/write synchronous so requests in this server cannot
  // interleave. Both dashboard listeners use this same store.
  function write(threads) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temp, JSON.stringify(threads), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  }

  function change(id, transform) {
    const threads = read();
    const index = threads.findIndex(thread => thread.id === id);
    if (index < 0) return null;
    const updated = transform(threads[index]);
    if (updated) threads[index] = updated;
    else threads.splice(index, 1);
    write(threads);
    return updated || true;
  }

  return {
    list() {
      return read()
        .filter(({ title }) => title?.trim() && !opaqueTitle.test(title.trim()))
        .map(({ messages, vpsSessionId, ...summary }) => summary)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    get(id) { return read().find(thread => thread.id === id); },
    busy(id) { return active.has(id); },
    begin(id, selection, content, options = {}) {
      const threads = read();
      const index = id ? threads.findIndex(thread => thread.id === id) : -1;
      if (id && index < 0) return null;
      const previous = threads[index];
      const now = new Date().toISOString();
      const editIndex = options?.editIndex;
      const isEdit = Boolean(
        previous &&
        Number.isInteger(editIndex) &&
        editIndex >= 0 &&
        editIndex < previous.messages.length &&
        previous.messages[editIndex]?.role === 'user'
      );
      if (Number.isInteger(editIndex) && previous && !isEdit) return null;
      const baseMessages = isEdit ? previous.messages.slice(0, editIndex) : (previous?.messages || []);
      const firstOriginalTitle = previous?.messages?.[0]?.content ? titleForPrompt(previous.messages[0].content) : '';
      const nextTitle = !previous?.title
        ? titleForPrompt(content)
        : (isEdit && editIndex === 0 && previous.title === firstOriginalTitle)
          ? titleForPrompt(content)
          : previous.title;
      const thread = {
        id: previous?.id || randomUUID(),
        title: nextTitle,
        ...selection,
        vpsSessionId: null,
        createdAt: previous?.createdAt || now,
        updatedAt: now,
        messages: [...baseMessages, { role: 'user', content, at: now, ...(isEdit ? { edited: true } : {}) }],
      };
      if (previous) threads[index] = thread;
      else threads.push(thread);
      write(threads);
      active.add(thread.id);
      return {
        previous: previous ? { ...previous, messages: baseMessages, vpsSessionId: isEdit ? null : previous.vpsSessionId } : undefined,
        thread,
      };
    },
    finish(id, content, session, metadata = {}) {
      if (!active.has(id)) return null;
      const now = new Date().toISOString();
      return change(id, thread => ({
        ...thread,
        vpsSessionId: session || null,
        updatedAt: now,
        messages: [...thread.messages, { role: 'assistant', content, at: now, ...metadata }],
      }));
    },
    release(id) { active.delete(id); },
    rename(id, value) {
      const title = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
      if (!title || title.length > 100 || opaqueTitle.test(title)) return false;
      return change(id, thread => ({ ...thread, title }));
    },
    remove(id) { return change(id, () => null); },
  };
}

module.exports = { createOperatorChats, titleForPrompt };
