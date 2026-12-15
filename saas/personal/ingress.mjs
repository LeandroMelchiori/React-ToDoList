import {isIPv4} from 'node:net';

export function proxyAddress(env) {
  if (!env.TASKFLOW_PROXY_IP) return undefined;
  if (env.NODE_ENV !== 'production' || !isIPv4(env.TASKFLOW_PROXY_IP))
    throw Error('El proxy requiere producción y una dirección IPv4 exacta');
  return env.TASKFLOW_PROXY_IP;
}

export function trustedIngress(req, proxy) {
  return !proxy || (req.socket.remoteAddress === proxy &&
    req.headers['x-forwarded-proto'] === 'https');
}

export async function probe(req,res,pool) {
  if (!['/healthz','/readyz'].includes(req.url)) return false;
  if (req.method !== 'GET' || req.socket.remoteAddress !== '127.0.0.1' || req.headers?.['x-forwarded-proto']) {
    res.writeHead(404).end();
    return true;
  }
  try {
    if (req.url === '/readyz') await pool.query('SELECT owner FROM personal_agenda LIMIT 0');
    res.writeHead(204).end();
  } catch {
    res.writeHead(503).end();
  }
  return true;
}
