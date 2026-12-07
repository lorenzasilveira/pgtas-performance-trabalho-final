import http from 'k6/http';
import { BASE_URL } from '../env.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function registerCustomer(customer) {
  return http.post(`${BASE_URL}/auth/register`, JSON.stringify(customer), {
    headers: JSON_HEADERS,
    tags: { name: 'auth_register' },
  });
}

export function login(email, password) {
  return http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email, password }),
    { headers: JSON_HEADERS, tags: { name: 'auth_login' } }
  );
}

export function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}
