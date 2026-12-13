import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration tests write to their own database and never touch development data.
    env: { NODE_ENV: 'test', DB_NAME: 'blade_co_test', SHOP_TIMEZONE: 'Europe/Kyiv', SLOT_STEP_MIN: '30' },
    testTimeout: 20_000,
  },
});
