import http from 'k6/http';
import { BASE_URL } from '../env.js';
import { authHeaders } from './auth.js';

export function createOrder(token) {
  return http.post(`${BASE_URL}/orders`, null, {
    headers: authHeaders(token),
    tags: { name: 'create_order' },
  });
}

export function listOrders(token) {
  return http.get(`${BASE_URL}/orders`, {
    headers: authHeaders(token),
    tags: { name: 'list_orders' },
  });
}
