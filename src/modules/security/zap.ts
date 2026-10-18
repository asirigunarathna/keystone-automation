import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { FrameworkError } from '@core';
import { RISKS, type Risk } from './settings';

const run = promisify(execFile);

export interface ZapAlert {
  plugin: string;
  name: string;
  risk: Risk;
  /** Number of URLs the alert was raised on. */
  count: number;
  solution: string;
}

/**
 * ZAP baseline: spider for a bounded time, then passive rules only. It sends no attacks, so it is
 * safe against shared environments; active scanning is a separate, explicitly approved activity.
 */
export async function zapBaseline(o: {
  url: string;
  outDir: string;
  image: string;
  spiderMinutes: number;
}): Promise<{ alerts: ZapAlert[]; report: string; html: string }> {
  fs.mkdirSync(o.outDir, { recursive: true });
  const cli = process.env.CONTAINER_CLI ?? 'docker';
  const target = o.url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/])/, '//host.docker.internal');
  // No host folder is opened to other users (#602): ZAP writes to a throwaway named volume handed to
  // its own user, and the reports are copied out afterwards.
  const name = `keystone-zap-${process.pid}-${Date.now()}`;
  try {
    await run(cli, [
      'run',
      '--rm',
      '--user',
      'root',
      '-v',
      `${name}:/zap/wrk`,
      o.image,
      'chown',
      'zap:zap',
      '/zap/wrk',
    ]);
    await run(
      cli,
      [
        'run',
        '--name',
        name,
        '-v',
        `${name}:/zap/wrk`,
        '--add-host=host.docker.internal:host-gateway',
        o.image,
        'zap-baseline.py',
        '-t',
        target,
        '-m',
        String(o.spiderMinutes),
        '-J',
        'zap.json',
        '-r',
        'zap.html',
        '-I',
      ],
      { maxBuffer: 20 * 1024 * 1024 },
    );
    for (const file of ['zap.json', 'zap.html']) await run(cli, ['cp', `${name}:/zap/wrk/${file}`, o.outDir]);
  } catch (error) {
    const e = error as { code?: number | string; stderr?: string; stdout?: string };
    if (e.code === 'ENOENT')
      throw new FrameworkError(
        `No "${cli}" CLI: the security baseline needs a container runtime (docs/execution.md)`,
        'SECURITY_NO_RUNNER',
      );
    // With -I, a non-zero exit means ZAP itself failed (target unreachable, bad URL).
    throw new FrameworkError(
      `ZAP baseline failed (${e.code}): ${String(e.stderr || e.stdout || '')
        .trim()
        .split('\n')
        .slice(-3)
        .join(' | ')}`,
      'SECURITY_ZAP_FAILED',
    );
  } finally {
    await run(cli, ['rm', '-f', name]).catch(() => undefined);
    await run(cli, ['volume', 'rm', '-f', name]).catch(() => undefined);
  }
  const report = `${o.outDir}/zap.json`;
  return {
    alerts: zapAlerts(JSON.parse(fs.readFileSync(report, 'utf8'))),
    report,
    html: `${o.outDir}/zap.html`,
  };
}

/** ZAP's traditional JSON report (baseline or the proxy's API) as alerts by plugin. */
export function zapAlerts(doc: {
  site?: {
    alerts: { pluginid: string; alert: string; riskcode: string; count: string; solution: string }[];
  }[];
}): ZapAlert[] {
  return (doc.site ?? []).flatMap((s) =>
    s.alerts.map((a) => ({
      plugin: a.pluginid,
      name: a.alert,
      risk: RISKS[Number(a.riskcode)] ?? 'info',
      count: Number(a.count),
      solution: a.solution.replace(/<[^<>]{1,500}>/g, '').trim(),
    })),
  );
}
