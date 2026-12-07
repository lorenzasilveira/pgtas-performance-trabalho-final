import http from 'k6/http';
import { BASE_URL } from '../env.js';

export function getStatus() {
  return http.get(`${BASE_URL}/status`, { tags: { name: 'status' } });
}
