# Testes de Performance com k6 — E-commerce Performance Lab API

Projeto de testes de performance com [k6](https://k6.io/) sobre a
[E-commerce Performance Lab API](https://github.com/tiagotaq/ecommerce_performance_lab_api)
(código incluído em [`api/`](api/) para que seja possível rodar o teste
localmente, sem depender de nenhum serviço externo).

## Estrutura do projeto

```
api/                          # código da API (Node.js + Express), em memória
test/
  k6/
    fixtures/
      usuarios_login.json      # massa de dados fixa (Data Driven Test)
    helpers/
      env.js                   # variáveis de ambiente
      generators.js            # geração dinâmica de dados únicos
      metrics.js               # métricas customizadas
      requests/
        health.js              # GET /status
        auth.js                # POST /auth/register, POST /auth/login
        catalog.js              # GET /products, GET /search/products
        cart.js                 # POST /cart/items
        orders.js                # POST /orders, GET /orders
    tests/
      closedShopping.js        # cenário 1 — modelo fechado (jornada de compra)
      dataDrivenLogin.js       # cenário 2 — modelo fechado (data driven test)
      catalogOpenModel.js      # cenário 3 — modelo aberto (catálogo)
    reports/                   # relatórios HTML do web dashboard do k6
docs/                          # documento de evidência do bônus (bug de performance)
  imagens/                      # prints referenciados pelo documento de evidência
```

## Como rodar

### 1. Subir a API localmente

```bash
cd api
npm install
npm start
```

A API sobe em `http://localhost:3000` (dados recriados a cada `npm start`).

### 2. Instalar o k6

Veja as instruções oficiais em https://k6.io/docs/get-started/installation/.

### 3. Rodar cada cenário

A partir da raiz do projeto:

```bash
# Cenário 1 — modelo fechado, jornada completa de compra
k6 run test/k6/tests/closedShopping.js

# Cenário 2 — modelo fechado, login com massa de dados fixa (Data Driven Test)
k6 run test/k6/tests/dataDrivenLogin.js

# Cenário 3 — modelo aberto, navegação no catálogo
k6 run test/k6/tests/catalogOpenModel.js
```

Todas as variáveis de ambiente têm valor padrão (ver `test/k6/helpers/env.js`),
mas podem ser sobrescritas com `-e`, por exemplo:

```bash
k6 run -e BASE_URL=http://localhost:3000 -e SLO_MS=400 -e SHOPPING_VUS=20 test/k6/tests/closedShopping.js
```

## Onde cada conceito foi aplicado

| Conceito | Onde foi aplicado |
|---|---|
| **Ramp-up e ramp-down (stages)** | `test/k6/tests/closedShopping.js` e `test/k6/tests/dataDrivenLogin.js`: o executor `ramping-vus` sobe de 0 até o pico de VUs, sustenta a carga e desce de volta a 0, em `options.scenarios.*.stages`. `test/k6/tests/catalogOpenModel.js`: o executor `ramping-arrival-rate` aplica o mesmo princípio sobre a taxa de requisições/segundo (`stages` subindo até `CATALOG_OPEN_RATE` e depois voltando a 0). |
| **Think Time (sleep)** | Função `thinkTime()` em `test/k6/tests/closedShopping.js` e em `test/k6/tests/dataDrivenLogin.js`, que pausa a execução por um tempo aleatório (`Math.random()` entre `THINK_TIME_MIN_S` e `THINK_TIME_MAX_S`) entre cada ação do usuário simulado. Não é usado em `catalogOpenModel.js` de propósito: no modelo aberto a taxa de chegada já é controlada pelo executor, e uma pausa manual atrapalharia o throughput configurado. |
| **Checks** | `check()` em todos os três arquivos de teste, validando status HTTP e campos da resposta (ex.: `token presente`, `lista não vazia`, `total maior que zero`, latência abaixo do SLO). |
| **Thresholds** | `options.thresholds` nos três arquivos de teste: limite de latência (`http_req_duration: p(95)<SLO_MS`), limite de falhas (`http_req_failed: rate<0.01`) e thresholds sobre métricas customizadas (`checkout_duration`, `login_success_rate`) e por tag de endpoint (`http_req_duration{name:list_products}`). |
| **Geração dinâmica de dados únicos** | `test/k6/helpers/generators.js` (`buildUniqueCustomer`): combina `Date.now()`, `__VU`, `__ITER` e um número aleatório para gerar um nome/e-mail de cliente que nunca se repete entre iterações ou VUs. Usado em `closedShopping.js` para cadastrar um cliente novo a cada iteração. |
| **Reaproveitamento de dados de outra request** | Em `closedShopping.js` e em `dataDrivenLogin.js`: o `token` retornado por `POST /auth/login` é guardado em uma variável e reutilizado nas chamadas autenticadas seguintes da mesma iteração (listar produtos, adicionar ao carrinho, fechar pedido, listar pedidos). Em `closedShopping.js` também há reaproveitamento da lista de produtos obtida no `setup()` como *fallback* quando `GET /products` falha durante a iteração. |
| **Variáveis de ambiente** | `test/k6/helpers/env.js` centraliza a leitura de todas as flags `-e` (`BASE_URL`, `SLO_MS`, `THINK_TIME_MIN_S`, `THINK_TIME_MAX_S`, `SHOPPING_VUS`, `LOGIN_DDT_VUS`, `CATALOG_OPEN_RATE`), cada uma com um valor padrão. |
| **Leitura de massa de dados externa via Shared Array (Data Driven Test)** | `test/k6/tests/dataDrivenLogin.js`: `SharedArray('usuarios_login', ...)` lê o arquivo `test/k6/fixtures/usuarios_login.json` uma única vez e compartilha essa cópia entre todos os VUs, em vez de cada VU carregar o próprio JSON. Cada VU usa um usuário da massa com base no seu índice (`__VU % usuariosMassaDados.length`). |
| **Uso da função `setup`** | `closedShopping.js`: confere se a API está no ar (`GET /status`) e busca uma amostra de produtos para servir de *fallback*. `dataDrivenLogin.js`: cadastra, uma única vez antes da carga começar, todos os usuários da massa de dados (necessário porque a API guarda tudo em memória e é recriada a cada `npm start`). |
| **Criação de métricas customizadas** | `test/k6/helpers/metrics.js`: `checkout_duration` e `add_to_cart_duration` (`Trend`, tempo em ms de operações de negócio específicas), `login_success_rate` (`Rate`, percentual de logins bem-sucedidos) e `catalog_slo_breaches` (`Counter`, quantidade de respostas do catálogo que ficaram fora do SLO). |
| **Aplicação de carga com modelo fechado (VUs)** | `closedShopping.js` e `dataDrivenLogin.js` usam o executor `ramping-vus`: a carga é definida pela quantidade de usuários virtuais simultâneos, e cada VU só inicia uma nova iteração depois de terminar a anterior. |
| **Aplicação de carga com modelo aberto (throughput)** | `catalogOpenModel.js` usa o executor `ramping-arrival-rate`: a carga é definida por uma taxa de iterações por segundo, e o k6 aloca VUs (até `maxVUs`) conforme necessário para sustentar essa taxa, independente da latência de cada resposta. |
| **Modularização de testes** | Toda a lógica de requisição HTTP fica fora dos arquivos de teste, dividida por domínio em `test/k6/helpers/requests/` (`health.js`, `auth.js`, `catalog.js`, `cart.js`, `orders.js`). Variáveis de ambiente, geração de dados e métricas também são módulos próprios (`env.js`, `generators.js`, `metrics.js`), importados pelos três arquivos de teste em `test/k6/tests/`. |

## SLO

O SLO combinado é de latência até **400 ms**, verificado no percentil 95
(`p(95) < 400`) em todos os cenários, via a variável de ambiente `SLO_MS`
(`test/k6/helpers/env.js`).

## Bônus — endpoints com lentidão/erros acima do esperado

Ao aumentar a carga dos cenários (mais VUs em `dataDrivenLogin.js` e mais
iterações/segundo em `catalogOpenModel.js`), os testes passaram a
evidenciar **3 endpoints com desempenho abaixo do esperado**, visíveis
diretamente nos relatórios do k6:

| Endpoint | O que os testes mostraram | Onde foi evidenciado |
|---|---|---|
| `GET /products` e `GET /search/products` | Latência que normalmente fica na casa de dezenas de milissegundos passou a **p(95) de 2,5 s e 2,01 s**, respectivamente, quando a taxa real de requisições do cenário subiu para a casa de ~68,5 req/s | `catalogOpenModel.js`: checks `abaixo de 400ms` falharam em cerca de 80% das chamadas (20% de sucesso para produtos, 19% para busca), e os thresholds `http_req_duration{name:list_products}` e `http_req_duration{name:search_products}` (ambos `p(95)<400`) foram estourados. |
| `GET /orders` | Passou a responder com erro (não-2xx) em parte das chamadas conforme a carga aumentou, mesmo com o login sempre funcionando 100% das vezes | `dataDrivenLogin.js`: com a taxa real de requisições em torno de ~32,5 req/s, o check `pedidos do usuário: status 200` falhou em **~11% das chamadas** (74 de 704), levando o threshold `http_req_failed: rate<0.01` a estourar (5,21% observado). |

Em ambos os casos, nos cenários com menos carga (poucos VUs / taxa baixa de
requisições) esses mesmos endpoints respondiam normalmente, dentro do SLO —
o problema só aparece a partir de um certo volume de requisições por
segundo, o que é consistente com uma degradação de desempenho sob carga.

### Como reproduzir

```bash
k6 run test/k6/tests/dataDrivenLogin.js
k6 run test/k6/tests/catalogOpenModel.js
```

Nessas duas execuções os thresholds de `http_req_duration`/`http_req_failed`
são esperados **falhar** — isso é o comportamento correto, pois evidencia a
degradação real da API sob carga, e não um defeito no script de teste.

Documento completo com explicação, trechos de código, métricas e prints
dessa descoberta: pasta [`docs/`](docs/).

## Web dashboard (relatório HTML de uma execução)

O relatório HTML do web dashboard de uma execução fica em `test/k6/reports/`.
