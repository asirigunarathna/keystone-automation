import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { FrameworkError } from '@core';

const run = promisify(execFile);

/**
 * ZAP as a proxy (#639): the browser tests themselves drive the traffic through ZAP, so its passive
 * rules see exactly the journeys the suite covers, signed-in pages included, with no spider and no
 * attacks. ZAP runs on the host network bound to 127.0.0.1, so localhost targets resolve as the
 * browser sees them and its API is reachable from this machine only.
 */
export interface ZapProxy {
  /** The proxy address for Playwright's use.proxy.server. */
  server: string;
  container: string;
  port: number;
}

const api = (port: number) => `http://127.0.0.1:${port}`;
const get = async (url: string): Promise<unknown> => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};

/** ZAP's bind address on the host network for this container runtime (see startZapProxy). */
export const zapBind = (operatingSystem: string): string =>
  /orbstack/i.test(operatingSystem) ? '0.0.0.0' : '127.0.0.1';

export async function startZapProxy(o: {
  image: string;
  port?: number;
  timeoutMs?: number;
}): Promise<ZapProxy> {
  const port = o.port ?? 8095;
  const cli = process.env.CONTAINER_CLI ?? 'docker';
  const container = `keystone-zap-proxy-${process.pid}`;
  // On OrbStack the host network is its Linux VM: the VM's 127.0.0.1 is not the Mac's, while a port on
  // all addresses is forwarded to the Mac's loopback only (verified: not reachable on the LAN address).
  // Elsewhere the host network is the host itself, and 127.0.0.1 is right.
  const runtime = await run(cli, ['info', '--format', '{{.OperatingSystem}}'])
    .then((r) => r.stdout)
    .catch(() => '');
  const bind = zapBind(runtime);
  try {
    await run(cli, [
      'run',
      '-d',
      '--rm',
      '--name',
      container,
      '--network',
      'host',
      o.image,
      'zap.sh',
      '-daemon',
      '-host',
      bind,
      '-port',
      String(port),
      // Reachable from this machine only (see above), so the API needs no key; the browser's CA trust
      // is not touched (https targets are accepted as they are, like the baseline's).
      '-config',
      'api.disablekey=true',
    ]);
  } catch (error) {
    const e = error as { code?: string; stderr?: string };
    throw new FrameworkError(
      e.code === 'ENOENT'
        ? `No "${cli}" CLI: the ZAP proxy runs in a container runtime`
        : `ZAP proxy did not start: ${String(e.stderr ?? '').trim()}`,
      'SECURITY_ZAP_FAILED',
    );
  }
  const deadline = Date.now() + (o.timeoutMs ?? 120_000);
  for (;;) {
    try {
      await get(`${api(port)}/JSON/core/view/version/`);
      return { server: api(port), container, port };
    } catch {
      if (Date.now() > deadline) {
        await stopZapProxy({ container });
        throw new FrameworkError(`ZAP proxy did not answer on ${api(port)}`, 'SECURITY_ZAP_FAILED');
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

/**
 * Waits for the passive scan to finish the recorded traffic, then returns ZAP's traditional JSON
 * report: the same document the baseline writes, so findings import the same way.
 */
export async function zapProxyReport(p: Pick<ZapProxy, 'port'>, timeoutMs = 120_000): Promise<unknown> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { recordsToScan } = (await get(`${api(p.port)}/JSON/pscan/view/recordsToScan/`)) as {
      recordsToScan: string;
    };
    if (Number(recordsToScan) === 0) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return get(`${api(p.port)}/OTHER/core/other/jsonreport/`);
}

export async function stopZapProxy(p: Pick<ZapProxy, 'container'>): Promise<void> {
  await run(process.env.CONTAINER_CLI ?? 'docker', ['rm', '-f', p.container]).catch(() => undefined);
}
