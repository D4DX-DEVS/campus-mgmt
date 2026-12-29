// Dummy settings. There is deliberately no MONGODB_URI: tests must never reach a real database.
delete process.env.MONGODB_URI;
Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-only',
  DOTENV_CONFIG_PATH: '/dev/null',
  DO_SPACES_KEY: 'x',
  DO_SPACES_SECRET: 'x',
  DO_SPACES_ENDPOINT: 'http://127.0.0.1:9',
  DO_SPACES_CDN_ENDPOINT: 'http://127.0.0.1:9',
  DO_SPACES_BUCKET: 'x',
  DO_SPACES_FOLDER: 'x'
});
