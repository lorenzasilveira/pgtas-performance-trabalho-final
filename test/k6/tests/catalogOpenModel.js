import { check } from 'k6';
import { listProducts, searchProducts } from '../helpers/requests/catalog.js';
import { catalogSloBreaches } from '../helpers/metrics.js';
import { SLO_MS, CATALOG_OPEN_RATE } from '../helpers/env.js';

export const options = {
  scenarios: {
    catalogo_modelo_aberto: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: 60,
      maxVUs: 250,
      stages: [
        { duration: '15s', target: CATALOG_OPEN_RATE },
        { duration: '20s', target: CATALOG_OPEN_RATE },
        { duration: '10s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: [`p(95)<${SLO_MS}`],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:list_products}': [`p(95)<${SLO_MS}`],
    'http_req_duration{name:search_products}': [`p(95)<${SLO_MS}`],
  },
};

export default function () {
  const productsRes = listProducts();
  const productsOk = check(productsRes, {
    'catálogo produtos: status 200': (r) => r.status === 200,
    [`catálogo produtos: abaixo de ${SLO_MS}ms`]: (r) => r.timings.duration < SLO_MS,
  });
  if (!productsOk) {
    catalogSloBreaches.add(1, { endpoint: 'products' });
  }

  const searchRes = searchProducts('notebook');
  const searchOk = check(searchRes, {
    'catálogo busca: status 200': (r) => r.status === 200,
    [`catálogo busca: abaixo de ${SLO_MS}ms`]: (r) => r.timings.duration < SLO_MS,
  });
  if (!searchOk) {
    catalogSloBreaches.add(1, { endpoint: 'search' });
  }
}
