// k6 starter (not tuned): replace the request with the domain's busiest read path.
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { thresholds: { checks: ['rate>0.99'] } };

export default function () {
  const res = http.get(`${__ENV.BASE_URL}/<resource>`);
  check(res, { 'status 200': (r) => r.status === 200 });
  sleep(0.5);
}
