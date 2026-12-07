import http from 'k6/http';
import { BASE_URL } from '../env.js';

export function listProducts() {
  return http.get(`${BASE_URL}/products?page=1&limit=20`, {
    tags: { name: 'list_products' },
  });
}

export function searchProducts(term) {
  return http.get(`${BASE_URL}/search/products?q=${encodeURIComponent(term)}`, {
    tags: { name: 'search_products' },
  });
}
