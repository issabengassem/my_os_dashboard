function createHermesHealth(sshExec, now = Date.now) {
  let state = { state: 'checking', checkedAt: null, lastSuccessAt: null, detail: '' };
  let pending;
  return async function check(force = false) {
    if (pending) return pending;
    if (!force && state.checkedAt !== null && now() - state.checkedAt < 30000) return state;
    pending = new Promise(resolve => {
      sshExec('hermes serve --status 2>&1', { timeout: 10000, connectTimeout: 5 }, (error, stdout) => {
        const text = String(stdout || '');
        const online = !error && !/not running|stopped|inactive/i.test(text) &&
          /hermes.*process.*running|\bPID\s*[:=]?\s*\d+/i.test(text);
        const checkedAt = now();
        state = {
          state: online ? 'ready' : 'offline',
          checkedAt,
          lastSuccessAt: online ? checkedAt : state.lastSuccessAt,
          detail: online ? 'SSH reached the VPS and found a running Hermes serve process. Individual model routes are checked when you send.' :
            error?.killed || error?.code === 'ETIMEDOUT' ? 'SSH check timed out. Check the VPS connection and retry.' :
            error && !text.trim() ? 'SSH check failed. Check the Hermes SSH host and credentials, then retry.' :
            'Hermes did not report a running service. Check the service on the VPS and retry.',
        };
        resolve(state);
      });
    }).finally(() => { pending = null; });
    return pending;
  };
}

module.exports = { createHermesHealth };
