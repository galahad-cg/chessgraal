import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/__tests__/setupTests.ts',
    include: ['**/*.{test,spec}.{ts,tsx}'],
    // The working copies of external tools (.kilo, .claude/worktrees) contain the same tests: we do not run them twice.
    exclude: [...configDefaults.exclude, '**/.kilo/**', '**/.claude/worktrees/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
