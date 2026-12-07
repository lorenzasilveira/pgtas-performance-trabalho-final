import { SharedArray } from 'k6/data';
import { sleep, check } from 'k6';
import { registerCustomer, login } from '../helpers/requests/auth.js';
import { listOrders } from '../helpers/requests/orders.js';
import { loginSuccessRate } from '../helpers/metrics.js';
import { SLO_MS, LOGIN_DDT_VUS, THINK_TIME_MIN_S, THINK_TIME_MAX_S } from '../helpers/env.js';

export const usuariosMassaDados = new SharedArray('usuarios_login', function () {
  return JSON.parse(open('../fixtures/usuarios_login.json'));
});

export const options = {
  scenarios: {
    login_massa_dados_fechado: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: LOGIN_DDT_VUS },
        { duration: '20s', target: LOGIN_DDT_VUS },
        { duration: '10s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: [`p(95)<${SLO_MS}`],
    http_req_failed: ['rate<0.05'],
    login_success_rate: ['rate>0.95'],
  },
};

export function setup() {
  usuariosMassaDados.forEach((user) => registerCustomer(user));
}

function thinkTime() {
  sleep(Math.random() * (THINK_TIME_MAX_S - THINK_TIME_MIN_S) + THINK_TIME_MIN_S);
}

export default function () {
  const user = usuariosMassaDados[__VU % usuariosMassaDados.length];

  const loginRes = login(user.email, user.password);
  const loginOk = check(loginRes, {
    'login (massa de dados): status 200': (r) => r.status === 200,
    'login (massa de dados): token presente': (r) => !!r.json('token'),
  });
  loginSuccessRate.add(loginOk);
  if (!loginOk) {
    return;
  }

  const token = loginRes.json('token');
  thinkTime();

  const ordersRes = listOrders(token);
  check(ordersRes, { 'pedidos do usuário: status 200': (r) => r.status === 200 });
  thinkTime();
}
