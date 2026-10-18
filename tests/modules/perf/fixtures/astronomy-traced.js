// Live proof script (#639): browses the Astronomy Shop's API with W3C trace context, so every request
// under load can be opened in Jaeger. BASE_URL comes from Keystone.
/* global __ENV */
import http from 'k6/http';
import { check } from 'k6';
import { traced } from '/keystone/trace.js';

export default function () {
  const products = http.get(`${__ENV.BASE_URL}/api/products`, traced({ tags: { name: 'products' } }));
  check(products, { 'products listed': (r) => r.status === 200 });
  const id = products.status === 200 ? products.json('0.id') : 'OLJCESPC7Z';
  const product = http.get(`${__ENV.BASE_URL}/api/products/${id}`, traced({ tags: { name: 'product' } }));
  check(product, { 'product opened': (r) => r.status === 200 });
}
