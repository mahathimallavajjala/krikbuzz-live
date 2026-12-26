/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.ts'],
  clearMocks: true,
  verbose: true,
  setupFiles: ['<rootDir>/src/tests/setupEnv.ts'],
  testTimeout: 30000,
};
