/** Unit tests: no database, no network. Coverage is measured on the business logic. */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: 'src/.*\\.spec\\.ts$',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: true }] },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/*.controller.ts', // thin HTTP adapters: exercised by the end-to-end tests (test/)
    '!src/**/entities/**',
    '!src/**/*.entity.ts',
    '!src/**/*.typeorm.ts', // TypeORM adapters: covered by the integration tests (test/)
    '!src/database/migrate-cli.ts',
    '!src/catalogue-import/import-cli.ts',
    '!src/database/data-source.options.ts',
    '!src/database/pg-sql-runner.ts',
    '!src/testing.ts',
    '!src/app.factory.ts', // wiring of the HTTP pipeline: exercised by the end-to-end tests
    '!src/app.module.ts',
    '!src/auth/current-user.decorator.ts',
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'text', 'lcov'],
  coverageThreshold: { global: { statements: 80, branches: 70, functions: 80, lines: 80 } },
};
