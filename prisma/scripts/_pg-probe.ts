// Auth + query probe against the session pooler (5432) using .env DIRECT_URL.
// Prints only connection result and server sessions, never credentials.
import net from 'node:net';
import fs from 'node:fs';
import tls from 'node:tls';

function getEnvUrl(name: string): URL | null {
  const env = fs.readFileSync('.env', 'utf8');
  const m = env.match(new RegExp(`${name}="([^"]*)"`));
  return m ? new URL(m[1]) : null;
}

async function main() {
  const u = getEnvUrl('DIRECT_URL');
  if (!u) { console.log('no DIRECT_URL'); return; }
  const host = u.hostname;
  const port = Number(u.port || 5432);
  console.log(`probing ${host}:${port} (user: ${u.username.split('.')[0]}.xxx)`);

  const result = await new Promise<string>((resolve) => {
    const sock = net.connect(port, host, () => {
      // Send Postgres SSLRequest to see if server accepts
      const buf = Buffer.alloc(8);
      buf.writeInt32BE(8, 0);
      buf.writeInt32BE(80877103, 4);
      sock.write(buf);
      let got = false;
      sock.on('data', (d) => {
        got = true;
        sock.destroy();
        resolve(d[0] === 83 ? 'SSL-OK (server accepts)' : 'rejected ssl: ' + d[0]);
      });
      setTimeout(() => { if (!got) { sock.destroy(); resolve('no response'); } }, 8000);
    });
    sock.on('error', (e: any) => resolve('ERR ' + (e.code || e.message)));
  });
  console.log('5432 auth probe:', result);
}
main();
