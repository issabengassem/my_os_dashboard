const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { randomUUID } = require('crypto');

const PROVIDER_ALLOWED_HOSTS = {
  kie: ['kie.ai', '.kie.ai', 'aiquickdraw.com', '.aiquickdraw.com', 'redpandaai.co', '.redpandaai.co', 'r2.cloudflarestorage.com', '.r2.cloudflarestorage.com', 'storage.googleapis.com'],
  higgsfield: ['higgsfield.ai', '.higgsfield.ai', 'd3u0tzju9qaucj.cloudfront.net', '.cloudfront.net', '.amazonaws.com', 'r2.cloudflarestorage.com', '.r2.cloudflarestorage.com', 'storage.googleapis.com'],
};
const DEFAULT_ALLOWED_HOSTS = [...new Set([...PROVIDER_ALLOWED_HOSTS.kie, ...PROVIDER_ALLOWED_HOSTS.higgsfield])];

function getAllowedHosts(options = {}) {
  const extra = String(process.env.MEDIA_ALLOWED_HOSTS || '')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  if (Array.isArray(options.allowedHosts) && options.allowedHosts.length) {
    return [...options.allowedHosts.map(s => String(s).trim().toLowerCase()), ...extra];
  }
  const base = options.provider && PROVIDER_ALLOWED_HOSTS[options.provider]
    ? PROVIDER_ALLOWED_HOSTS[options.provider]
    : DEFAULT_ALLOWED_HOSTS;
  return [...base, ...extra];
}

function isAllowedHost(hostname, allowlist) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || net.isIP(host) || (host.startsWith('[') && host.endsWith(']'))) return false;
  return allowlist.some(rule => {
    if (!rule) return false;
    if (rule.startsWith('*.')) {
      const suffix = rule.slice(1);
      return host.endsWith(suffix) && host.length > suffix.length;
    }
    if (rule.startsWith('.')) return host.endsWith(rule) && host.length > rule.length;
    return host === rule;
  });
}

function isPublicIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a >= 224) return false;
  return true;
}

function isPublicIp(ip) {
  const clean = String(ip || '').toLowerCase().split('%')[0];
  const ver = net.isIP(clean);
  if (ver === 4) return isPublicIpv4(clean);
  if (ver !== 6) return false;
  if (clean === '::' || clean === '::1') return false;
  const v4Mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4Mapped) return isPublicIpv4(v4Mapped[1]);
  const v4HexMapped = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (v4HexMapped) {
    const hi = parseInt(v4HexMapped[1], 16);
    const lo = parseInt(v4HexMapped[2], 16);
    return isPublicIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
  }
  const firstWord = parseInt(clean.split(':')[0] || '0', 16);
  if ((firstWord & 0xfe00) === 0xfc00) return false; // fc00::/7 ULA
  if ((firstWord & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if ((firstWord & 0xff00) === 0xff00) return false; // ff00::/8 multicast
  return true;
}

async function assertSafeRemoteMediaUrl(url, allowlist) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Invalid media URL.'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error('Blocked unsafe or non-HTTPS media URL.');
  }
  if (!isAllowedHost(parsed.hostname, allowlist)) {
    throw new Error(`Blocked untrusted media host: ${parsed.hostname}`);
  }
  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length || records.some(r => !isPublicIp(r.address))) {
    throw new Error(`Blocked non-public IP resolution for media host: ${parsed.hostname}`);
  }
  return parsed;
}

module.exports = async function downloadMedia(url, destination, optionsOrRedirects = 0) {
  const opts = typeof optionsOrRedirects === 'number'
    ? { redirects: optionsOrRedirects }
    : (optionsOrRedirects || {});
  const redirects = Number(opts.redirects) || 0;
  if (redirects > 5) throw new Error('Too many media redirects.');
  const allowlist = getAllowedHosts(opts);
  const parsed = await assertSafeRemoteMediaUrl(url, allowlist);
  const response = await fetch(parsed, { signal: AbortSignal.timeout(90000), redirect: 'manual' });
  if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
    await response.body?.cancel();
    const nextUrl = new URL(response.headers.get('location'), parsed).href;
    return module.exports(nextUrl, destination, { ...opts, redirects: redirects + 1 });
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Media download failed: HTTP ${response.status}`);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temp = destination + '.' + randomUUID() + '.part';
  let bytes = 0;
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      new Transform({
        transform(chunk, _enc, cb) {
          bytes += chunk.length;
          cb(bytes > 250 * 1024 * 1024 ? new Error('Media exceeds 250 MB.') : null, chunk);
        }
      }),
      fs.createWriteStream(temp)
    );
    fs.renameSync(temp, destination);
    return destination;
  } catch (e) {
    fs.rmSync(temp, { force: true });
    throw e;
  }
};
