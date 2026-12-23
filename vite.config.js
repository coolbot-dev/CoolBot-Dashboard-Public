import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv } from 'vite';

const config = defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Stripe: server routes and some libs read process.env; align with .env like SvelteKit private env
  for (const k of [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'STRIPE_PUBLISHABLE_KEY',
    'STRIPE_PRICE_1M',
    'STRIPE_PRICE_2_5M',
    'STRIPE_PRICE_5M',
    'STRIPE_PRICE_10M',
    'STRIPE_PRICE_20M',
    'STRIPE_PRICE_50M',
    'STRIPE_PRICE_SUB_10M',
    'STRIPE_PRICE_SUB_20M',
    'STRIPE_PRICE_SUB_50M'
  ]) {
    if (env[k]) process.env[k] = env[k];
  }

  return {
    plugins: [tailwindcss(), sveltekit()],
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.{test,spec}.{js,ts}']
    },
    resolve: {
      conditions: mode === 'test' ? ['browser'] : []
    },
    build: {
      chunkSizeWarningLimit: 1000,
      sourcemap: false
    },
    optimizeDeps: {
      holdUntilCrawlEnd: false,
      include: ['chart.js', 'chartjs-adapter-date-fns', 'lucide-svelte']
    },
    server: {
      port: 5173,
      strictPort: true,
      fs: {
        strict: false
      },
      watch: {
        // Windows chokes when Vite accumulates tens of thousands of FSWatchers.
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/.svelte-kit/output/**',
          '**/.svelte-kit/types/**',
          '**/.svelte-kit/vercel-tmp/**',
          '**/.svelte-kit-build/**',
          '**/dist/**',
          '**/.vercel/**',
          '**/build/**',
          '**/.playwright-mcp/**'
        ]
      }
    }
  };
});

export default config;
