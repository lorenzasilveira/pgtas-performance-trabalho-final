import { sleep, check } from 'k6';
import { buildUniqueCustomer } from '../helpers/generators.js';
import { registerCustomer, login } from '../helpers/requests/auth.js';
import { listProducts } from '../helpers/requests/catalog.js';
import { addItemToCart } from '../helpers/requests/cart.js';
import { createOrder } from '../helpers/requests/orders.js';
import { getStatus } from '../helpers/requests/health.js';
import {
  checkoutDuration,
  addToCartDuration,
  loginSuccessRate,
} from '../helpers/metrics.js';
import {
  SLO_MS,
  SHOPPING_VUS,
  THINK_TIME_MIN_S,
  THINK_TIME_MAX_S,
} from '../helpers/env.js';

export const options = {
  scenarios: {
    compra_modelo_fechado: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '15s', target: SHOPPING_VUS },
        { duration: '30s', target: SHOPPING_VUS },
        { duration: '15s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: [`p(95)<${SLO_MS}`],
    http_req_failed: ['rate<0.05'],
    checkout_duration: ['p(95)<2000'],
    login_success_rate: ['rate>0.95'],
  },
};

export function setup() {
  const health = getStatus();
  if (health.status !== 200) {
    throw new Error('API indisponível (GET /status não respondeu 200) antes de iniciar o teste.');
  }

  const productsRes = listProducts();
  const sampleProductIds =
    productsRes.status === 200
      ? productsRes.json('items').map((p) => p.id)
      : [];

  return { sampleProductIds };
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function thinkTime() {
  sleep(Math.random() * (THINK_TIME_MAX_S - THINK_TIME_MIN_S) + THINK_TIME_MIN_S);
}

export default function (setupData) {
  const customer = buildUniqueCustomer();

  const registerRes = registerCustomer(customer);
  check(registerRes, {
    'cadastro: status 201': (r) => r.status === 201,
  });
  thinkTime();

  const loginRes = login(customer.email, customer.password);
  const loginOk = check(loginRes, {
    'login: status 200': (r) => r.status === 200,
    'login: token presente na resposta': (r) => !!r.json('token'),
  });
  loginSuccessRate.add(loginOk);
  if (!loginOk) {
    return;
  }

  const token = loginRes.json('token');
  thinkTime();

  const productsRes = listProducts();
  const productsOk = check(productsRes, {
    'produtos: status 200': (r) => r.status === 200,
    'produtos: lista não vazia': (r) => (r.json('items') || []).length > 0,
  });
  thinkTime();

  let productId;
  if (productsOk) {
    productId = pickRandom(productsRes.json('items')).id;
  } else if (setupData.sampleProductIds.length) {
    productId = pickRandom(setupData.sampleProductIds);
  }
  if (!productId) {
    return;
  }

  const cartStart = Date.now();
  const cartRes = addItemToCart(token, productId, 1);
  addToCartDuration.add(Date.now() - cartStart);
  check(cartRes, { 'carrinho: status 201': (r) => r.status === 201 });
  thinkTime();

  const checkoutStart = Date.now();
  const orderRes = createOrder(token);
  checkoutDuration.add(Date.now() - checkoutStart);
  check(orderRes, {
    'pedido: status 201': (r) => r.status === 201,
    'pedido: total maior que zero': (r) => r.status !== 201 || r.json('total') > 0,
  });
  thinkTime();
}
