import http from 'k6/http';
import { BASE_URL } from '../env.js';
import { authHeaders } from './auth.js';

export function addItemToCart(token, productId, quantity) {
  return http.post(
    `${BASE_URL}/cart/items`,
    JSON.stringify({ productId, quantity }),
    {
      headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
      tags: { name: 'add_to_cart' },
    }
  );
}
