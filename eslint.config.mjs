import next from 'eslint-config-next';
export default [
  { ignores: ['node_modules/**', '.next/**', 'storage/**', '.test-storage/**', 'playwright-report/**', 'test-results/**', 'scripts/**', 'tests/db/**'] },
  ...next,
];
