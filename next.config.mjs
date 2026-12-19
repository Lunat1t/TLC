import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Сборка (и кэш Vercel) не замечает изменений PostCSS-плагинов и оставляет старый CSS.
const cssPipelineHash = ["./postcss.config.mjs", "./scripts/postcss-brick.cjs"]
  .reduce((hash, file) => hash.update(readFileSync(new URL(file, import.meta.url))), createHash("sha1"))
  .digest("hex");

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.BRICK_STUDIO_LAN_DEV === "1" ? { distDir: ".next-lan" } : {}),
  reactStrictMode: true,
  serverExternalPackages: ["@napi-rs/canvas", "pdfjs-dist"],
  webpack(config, { isServer }) {
    if (config.cache && typeof config.cache === "object") {
      config.cache = { ...config.cache, version: `${config.cache.version}|css-${cssPipelineHash}` };
    }
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false };
    }
    return config;
  },
  outputFileTracingIncludes: {
    "/api/instructions/*/preview": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    "/api/admin/instructions/link": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  async redirects() {
    return [
      // Главная только ведёт на дашборд. Серверный редирект вместо redirect() в странице:
      // страница динамическая (nonce CSP), и Next отдавал вместо него <meta http-equiv="refresh"> с задержкой.
      { source: '/', destination: '/dashboard', permanent: false },
      { source: '/controller.html', has: [{ type: 'query', key: 'project', value: '(?<projectId>.+)' }], destination: '/editor?id=:projectId', permanent: false },
      { source: '/controller.html', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // Сайт нельзя встроить в чужую страницу: иначе ребёнка можно заставить нажать кнопку
          // (оплата, «Выйти», удаление проекта) под прозрачной подложкой. Это базовая политика для
          // всех ответов; страницам middleware добавляет полную CSP с nonce (src/lib/csp.ts).
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/index.html',
        destination: '/',
      },
      {
        source: '/login.html',
        destination: '/login',
      },
      {
        source: '/editor.html',
        destination: '/editor',
      },
    ];
  },
};

export default nextConfig;
