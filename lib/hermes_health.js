const HEALTH_CMD = 'if command -v hermes >/dev/null 2>&1; then if XDG_RUNTIME_DIR="/run/user/$(id -u)" systemctl --user is-active --quiet hermes-gateway 2>/dev/null || pgrep -f "hermes.*(gateway|serve)" >/dev/null 2>&1; then echo "hermes process running"; else echo "stopped"; fi; fi';

function createHermesHealth(sshExec, now = Date.now) {
  let state = { state: 'checking', checkedAt: null, lastSuccessAt: null, detail: '' };
  let pending;
  return async function check(force = false) {
    if (pending) return pending;
    if (!force && state.checkedAt !== null && now() - state.checkedAt < 60000) return state;
    pending = new Promise(resolve => {
      sshExec(HEALTH_CMD, { timeout: 20000, connectTimeout: 8 }, (error, stdout) => {
        const text = String(stdout || '');
        const online = !error && !/not running|stopped|inactive/i.test(text) &&
          /hermes.*process.*running|\bPID\s*[:=]?\s*\d+/i.test(text);
        const checkedAt = now();
        state = {
          state: online ? 'ready' : 'offline',
          checkedAt,
          lastSuccessAt: online ? checkedAt : state.lastSuccessAt,
          detail: online ? 'SSH reached the VPS and confirmed Hermes gateway is running. Individual model routes are checked when you send.' :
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
