function buildUniqueSuffix() {
  const randomPart = Math.floor(Math.random() * 1_000_000);
  return `${Date.now()}-${__VU}-${__ITER}-${randomPart}`;
}

export function buildUniqueCustomer() {
  const suffix = buildUniqueSuffix();
  return {
    name: `Cliente Carga ${suffix}`,
    email: `cliente.carga.${suffix}@k6.teste.io`,
    password: 'Carga@123',
  };
}
