// Quick connectivity probe: try a raw TCP connect to Supabase pooler ports.
// No credentials used — just checks whether the ports accept new connections.
import net from 'node:net';

function probe(host: string, port: number, timeoutMs = 8000): Promise<string> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    const t = setTimeout(() => { sock.destroy(); resolve('TIMEOUT'); }, timeoutMs);
    sock.connect(port, host, () => { clearTimeout(t); sock.destroy(); resolve('OPEN'); });
    sock.on('error', (e: any) => { clearTimeout(t); resolve('ERR ' + (e.code || e.message)); });
  });
}

async function main() {
  const host = 'aws-1-ap-southeast-1.pooler.supabase.com';
  console.log('TCP probe', host);
  console.log('  5432:', await probe(host, 5432));
  console.log('  6543:', await probe(host, 6543));
}
main();
