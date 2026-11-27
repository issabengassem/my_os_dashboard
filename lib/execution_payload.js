// Workflow fields and node names are user-defined. Only these fixed labels
// and structural counts may cross the API boundary. Every value is masked.
const safeKeys = new Set([
  'body', 'headers', 'query', 'params', 'data', 'items', 'message', 'text',
  'status', 'result', 'email', 'password', 'token', 'apiKey', 'authorization',
  'cookie', 'set-cookie', 'Authorization', 'Cookie',
]);

function redact(value, depth = 0) {
  if (value === null || typeof value !== 'object') return '[redacted]';
  if (depth >= 5) return '[nested data redacted]';
  if (Array.isArray(value)) {
    return { itemCount: value.length, sample: value.slice(0, 10).map(item => redact(item, depth + 1)) };
  }
  const keys = Object.keys(value);
  const visible = keys.filter(key => safeKeys.has(key));
  const fields = Object.fromEntries(visible.map(key => [key, redact(value[key], depth + 1)]));
  if (keys.length > visible.length) fields['[other fields redacted]'] = keys.length - visible.length;
  return fields;
}

function executionPayload(execution) {
  const runData = execution?.data?.resultData?.runData;
  if (!runData || typeof runData !== 'object') return null;
  const output = [];
  let itemCount = 0;
  let nodeNumber = 0;
  for (const attempts of Object.values(runData)) {
    nodeNumber++;
    if (!Array.isArray(attempts)) continue;
    for (const attempt of attempts) {
      for (const branch of attempt?.data?.main || []) {
        if (!Array.isArray(branch)) continue;
        for (const item of branch) {
          if (!item || (item.json == null && item.binary == null)) continue;
          itemCount++;
          if (output.length === 25) continue;
          const sanitized = { node: nodeNumber };
          if (item.json != null) sanitized.json = redact(item.json);
          if (item.binary != null) sanitized.binary = '[redacted]';
          output.push(sanitized);
        }
      }
    }
  }
  return itemCount ? { itemCount, output, truncated: itemCount > output.length } : null;
}

module.exports = { executionPayload };
