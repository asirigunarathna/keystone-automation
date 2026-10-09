// k6 script (ADR 0012): run by the perf module with BASE_URL from the client config.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  // Script-level guard; budgets (p95, error rate) are checked by Keystone from the summary.
  thresholds: { checks: ['rate>0.99'] },
};

export default function () {
  const list = http.get(`${__ENV.BASE_URL}/owners`);
  check(list, { 'owners listed': (r) => r.status === 200 });
  const vets = http.get(`${__ENV.BASE_URL}/vets`);
  check(vets, { 'vets listed': (r) => r.status === 200 });
  sleep(0.5);
}
