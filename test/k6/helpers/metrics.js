import { Trend, Counter, Rate } from 'k6/metrics';

export const checkoutDuration = new Trend('checkout_duration', true);

export const addToCartDuration = new Trend('add_to_cart_duration', true);

export const loginSuccessRate = new Rate('login_success_rate');

export const catalogSloBreaches = new Counter('catalog_slo_breaches');
