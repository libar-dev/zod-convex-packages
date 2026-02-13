import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['__tests__/**/*.test.ts'],
    globals: true,
    environment: 'node',
  },
  css: false,
  root: path.resolve(__dirname),
  clearScreen: false,
  plugins: [],
});
