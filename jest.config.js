export default {
  rootDir: '.',
  verbose: true,
  resetModules: true,
  clearMocks: true,
  silent: false,
  preset: '@shelf/jest-mongodb',
  watchPathIgnorePatterns: ['globalConfig'],
  testMatch: ['**/src/**/*.test.js'],
  // enables integration tests, they cannot run in GH yet and require running docker-compose up beforehand
  // testMatch: ['**/src/**/*.test.js', "**/src/**/*.integration-test.js"],
  reporters: ['default', ['github-actions', { silent: false }], 'summary'],
  setupFiles: ['<rootDir>/.jest/setup-files.js'],
  setupFilesAfterEnv: ['<rootDir>/.jest/setup-files-after-env.js'],
  collectCoverageFrom: ['src/**/*.js'],
  coveragePathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/.server',
    'index.js'
  ],
  coverageDirectory: '<rootDir>/coverage',
  transform: {
    '^.+\\.(js|mjs)$': 'babel-jest'
  },
  transformIgnorePatterns: [
    `node_modules/(?!${[
      '@defra/hapi-tracing', // Supports ESM only
      'node-fetch', // Supports ESM only
      'uuid',
      'mongodb', // Its import('os') has to become a require under Jest
      '@defra/waste-movement-[^/]+', // The library and the packages it depends on
      '@joi/date', // Supports ESM only
      // Supports ESM only, as do these dependencies of it
      '@defra/hapi-auth-oidc',
      'openid-client',
      'oauth4webapi',
      'jose'
    ].join('|')}/)`
  ]
}
