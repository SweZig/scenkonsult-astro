import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'url';
import { prisPlatshallarePlugin } from './src/lib/prisplatshallare.mjs';

// Priser i löptext ({pris:SK-…}, {summa:…}, {teknikerpris} …) fylls i ur datan
// när src/data/*.json läses in — se src/lib/prisplatshallare.mjs.
const DATA_DIR = fileURLToPath(new URL('./src/data', import.meta.url));

export default defineConfig({
  site: 'https://scenkonsult.se',
  integrations: [
    tailwind(),
    sitemap({
      // Exkludera privata/admin-sidor från sitemap
      // (de har också noindex + robots.txt-Disallow, men sitemap-närvaro
      // gör att de hamnar i GSC "Discovered – currently not indexed" som skräp)
      filter: (page) =>
        !page.includes('/admin/') &&
        !page.includes('/order/') &&
        !page.includes('/sign/') &&
        !page.includes('/tack/') &&
        !page.includes('/feedback/mottaget/') &&
        // 301-omdirigering till LED-väggssidan — hör inte hemma i sitemap
        !page.includes('/for/guider/led-vagg-kalkylator/'),
    }),
  ],
  // Trailing slash = always → matchar WordPress-URLs exakt
  trailingSlash: 'always',
  // Aggressivare JS-minify via terser (default är esbuild)
  // Sparar ~3 KB JS per bundle vs esbuild — fixar PSI "Minifiera JavaScript"-flagga
  vite: {
    plugins: [prisPlatshallarePlugin(DATA_DIR)],
    build: {
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: false,  // behåll console.log för debugging i prod (Sven-loggning etc)
          passes: 2,
        },
        format: {
          comments: false,
        },
      },
    },
  },
});

