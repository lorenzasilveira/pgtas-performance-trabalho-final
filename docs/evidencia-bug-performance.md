# Evidência de problema de performance — degradação sob carga

Este documento registra, com evidências reais colhidas em execuções do
projeto, três endpoints da API que apresentam latência e taxa de erro muito
acima do esperado quando o volume de requisições por segundo aumenta.

## 1. Resumo

Rodando os cenários de carga deste projeto com mais VUs/maior taxa de
requisições, dois comportamentos ficaram evidentes:

- **`GET /products`** e **`GET /search/products`**: a latência, que fica na
  casa de dezenas de milissegundos sob carga baixa, passa para a casa de
  **segundos** (p95 de 2,01s a 2,5s) sob carga mais alta — muito acima do
  SLO combinado de 400ms.
- **`GET /orders`**: a taxa de erro, que é 0% sob carga baixa, sobe para
  cerca de **11%** sob carga mais alta (74 falhas em 704 chamadas a `GET /orders`).

## 2. Endpoint e requisição realizada

### 2.1. `GET /products` e `GET /search/products`

Chamados pelo módulo `test/k6/helpers/requests/catalog.js`:

```js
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
```

Usados no cenário de carga `test/k6/tests/catalogOpenModel.js`:

```js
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
```

### 2.2. `GET /orders`

Chamado pelo módulo `test/k6/helpers/requests/orders.js`:

```js
export function listOrders(token) {
  return http.get(`${BASE_URL}/orders`, {
    headers: authHeaders(token),
    tags: { name: 'list_orders' },
  });
}
```

Usado no cenário de carga `test/k6/tests/dataDrivenLogin.js`:

```js
const ordersRes = listOrders(token);
check(ordersRes, { 'pedidos do usuário: status 200': (r) => r.status === 200 });
```

## 3. Como reproduzir

Com a API rodando (`cd api && npm install && npm start`):

```bash
k6 run test/k6/tests/catalogOpenModel.js   # evidencia /products e /search/products
k6 run test/k6/tests/dataDrivenLogin.js    # evidencia /orders
```

## 4. Métricas coletadas (valores acima do esperado)

### 4.1. `catalogOpenModel.js` — latência de `/products` e `/search/products`

| Métrica | Esperado (SLO) | Observado |
|---|---|---|
| `http_req_duration{name:list_products}` p(95) | < 400ms | **2,5s** |
| `http_req_duration{name:search_products}` p(95) | < 400ms | **2,01s** |
| Check "abaixo de 400ms" (produtos) | ~100% | **20%** de sucesso (307 ok / 1224 falhas em 1531) |
| Check "abaixo de 400ms" (busca) | ~100% | **19%** de sucesso (301 ok / 1230 falhas em 1531) |
| Métrica customizada `catalog_slo_breaches` | próximo de 0 | **2454** respostas fora do SLO |
| `http_req_failed` | < 1% | 0,00% (nenhuma falha de status, só de latência) |
| Taxa real de requisições durante o teste | — | ~68,5 req/s (`http_reqs: 3062` em 44,7s) |

Trecho real do relatório do k6 para essa execução:

```
  █ THRESHOLDS

    http_req_duration
    ✗ 'p(95)<400' p(95)=2.01s

      {name:list_products}
      ✗ 'p(95)<400' p(95)=2.5s

      {name:search_products}
      ✗ 'p(95)<400' p(95)=2.01s

    http_req_failed
    ✓ 'rate<0.01' rate=0.00%

  █ TOTAL RESULTS
    ✓ catálogo produtos: status 200
    ✗ catálogo produtos: abaixo de 400ms
      ↳  20% — ✓ 307 / ✗ 1224
    ✓ catálogo busca: status 200
    ✗ catálogo busca: abaixo de 400ms
      ↳  19% — ✓ 301 / ✗ 1230

    CUSTOM
    catalog_slo_breaches...........: 2454   54.933056/s

    HTTP
    http_req_duration..............: avg=1.2s     p(90)=2.01s    p(95)=2.01s
      { name:list_products }.......: avg=790.02ms p(90)=816.92ms p(95)=2.5s
      { name:search_products }.....: avg=1.62s    p(90)=2.01s    p(95)=2.01s
    http_req_failed................: 0.00%  0 out of 3062
    http_reqs......................: 3062   68.543201/s

    EXECUTION
    dropped_iterations.............: 101    2.260896/s
```

### 4.2. `dataDrivenLogin.js` — taxa de erro de `/orders`

| Métrica | Esperado (SLO) | Observado |
|---|---|---|
| `http_req_failed` | < 1% | **5,21%** (74 em 1418 requisições) |
| Check "pedidos do usuário: status 200" | ~100% | **89%** de sucesso (630 ok / 74 falhas em 704) |
| Login (controle, sem degradação) | ~100% | 100% (704 de 704) — confirma que a degradação é específica de `/orders` |
| `http_req_duration` p(95) | < 400ms | 100,1ms (dentro do SLO — a degradação aqui é só de taxa de erro, não de latência) |
| Taxa real de requisições durante o teste | — | ~32,5 req/s (`http_reqs: 1418` em 43,6s) |

Trecho real do relatório do k6 para essa execução:

```
  █ THRESHOLDS

    http_req_duration
    ✓ 'p(95)<400' p(95)=100.1ms

    http_req_failed
    ✗ 'rate<0.01' rate=5.21%

    login_success_rate
    ✓ 'rate>0.95' rate=100.00%

  █ TOTAL RESULTS
    ✓ login (massa de dados): status 200
    ✓ login (massa de dados): token presente
    ✗ pedidos do usuário: status 200
      ↳  89% — ✓ 630 / ✗ 74

    CUSTOM
    login_success_rate.............: 100.00% 704 out of 704

    HTTP
    http_req_duration..............: avg=54.11ms p(90)=88.53ms p(95)=100.1ms
    http_req_failed................: 5.21%   74 out of 1418
    http_reqs......................: 1418    32.549413/s
```

## 5. Evidências visuais (prints)

![print do terminal](./imagens/catalogo-terminal.png)
![print do dashboard](./imagens/catalogo-dashboard.png)

![print do terminal](./imagens/dataDriven-terminal.png)
![print do dashboard](./imagens/dataDriven-dashboard.png)

## 6. Conclusão

Os dois cenários de carga (`catalogOpenModel.js` e `dataDrivenLogin.js`)
demonstram, com métricas reais e reproduzíveis, que:

1. `GET /products` e `GET /search/products` têm sua latência degradada em
   até ~6x o SLO combinado quando o throughput aumenta, mesmo sem nenhum
   erro de status (`http_req_failed` fica em 0%);
2. `GET /orders` passa a falhar (status não-2xx) em parte das chamadas sob
   carga mais alta, mesmo com a latência dentro do SLO e com a autenticação
   (`POST /auth/login`) permanecendo 100% estável.

Isso indica que o comportamento não é um defeito do script de teste, e sim
uma limitação de performance da própria API sob carga — exatamente o tipo de
problema que um teste de performance se propõe a encontrar.
