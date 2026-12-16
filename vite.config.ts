/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import type { ProxyOptions } from 'vite'

// Only React (used by every screen) gets its own chunk. The rest is left to Rollup, so maps,
// charts and other libraries download with the lazy page that uses them (initial load < 700 KB).
const getManualChunk = (id: string) => {
  if (!id.includes('node_modules')) return undefined;

  if (
    id.includes('react-dom') ||
    id.includes('react-router') ||
    id.includes('/react/')
  ) {
    return 'vendor-react';
  }

  return undefined;
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const devProxyTarget =
    env.VITE_DEV_PROXY_TARGET ||
    env.VITE_DEV_API_URL ||
    "http://localhost:3000";
  const meshCentralProxyTarget =
    env.VITE_MESHCENTRAL_PROXY_TARGET ||
    "https://192.168.200.39:8086";
  const meshCentralProxyOrigin = new URL(meshCentralProxyTarget).origin;

  const meshCentralProxy: ProxyOptions = {
    target: meshCentralProxyTarget,
    changeOrigin: true,
    secure: false,
    ws: true,
    configure: (proxy) => {
      proxy.on("proxyReq", (proxyReq) => {
        proxyReq.setHeader("origin", meshCentralProxyOrigin);
        proxyReq.setHeader("referer", `${meshCentralProxyOrigin}/`);
      });
      proxy.on("proxyReqWs", (proxyReq) => {
        proxyReq.setHeader("origin", meshCentralProxyOrigin);
        proxyReq.setHeader("referer", `${meshCentralProxyOrigin}/`);
      });
      proxy.on("proxyRes", (proxyRes) => {
        delete proxyRes.headers["x-frame-options"];
        delete proxyRes.headers["content-security-policy"];
        delete proxyRes.headers["content-security-policy-report-only"];

        const cookies = proxyRes.headers["set-cookie"];
        if (Array.isArray(cookies)) {
          proxyRes.headers["set-cookie"] = cookies.map((cookie) =>
            cookie
              .replace(/;\s*secure/gi, "")
              .replace(/;\s*samesite=(strict|lax|none)/gi, "; SameSite=Lax")
              .replace(/;\s*domain=[^;]+/gi, ""),
          );
        }
      });
    },
  };

  return {
    plugins: [react()],
    server: {
      port: Number(env.VITE_DEV_PORT || 3002),
      strictPort: true,
      proxy: {
        "/api": {
          target: devProxyTarget,
          changeOrigin: true,
          secure: false,
        },
        "/meshcentral": {
          ...meshCentralProxy,
          rewrite: (path: string) => path.replace(/^\/meshcentral/, "") || "/",
        },
        "/commander.ashx": meshCentralProxy,
        "/control.ashx": meshCentralProxy,
        "/control-redirect.ashx": meshCentralProxy,
        "/meshrelay.ashx": meshCentralProxy,
        "/meshdesktopmultiplex.ashx": meshCentralProxy,
        "/relay.ashx": meshCentralProxy,
        "/webrelay.ashx": meshCentralProxy,
        "/ipkvm.ashx": meshCentralProxy,
        "/mstscrelay.ashx": meshCentralProxy,
        "/sshrelay.ashx": meshCentralProxy,
        "/sshterminalrelay.ashx": meshCentralProxy,
        "/sshfilesrelay.ashx": meshCentralProxy,
        "/devicefile.ashx": meshCentralProxy,
        "/devicepowerevents.ashx": meshCentralProxy,
        "/downloadfile.ashx": meshCentralProxy,
        "/uploadfile.ashx": meshCentralProxy,
        "/uploadfilebatch.ashx": meshCentralProxy,
        "/uploadnodefile.ashx": meshCentralProxy,
        "/serverpic.ashx": meshCentralProxy,
        "/userimage.ashx": meshCentralProxy,
        "/refresh.ashx": meshCentralProxy,
        "/meshsettings.ashx": meshCentralProxy,
        "/meshuser.ashx": meshCentralProxy,
        "/meshagents.ashx": meshCentralProxy,
        "/meshagents": meshCentralProxy,
        "/meshsettings": meshCentralProxy,
        "/styles": meshCentralProxy,
        "/scripts": meshCentralProxy,
        "/js": meshCentralProxy,
        "/images": meshCentralProxy,
        "/sounds": meshCentralProxy,
        "/novnc": meshCentralProxy,
        "/mstsc": meshCentralProxy,
        "/favicon.ico": meshCentralProxy,
        "/MeshServerRootCert.cer": meshCentralProxy,
      },
    },
    preview: {
      port: Number(env.VITE_DEV_PORT || 3002),
      strictPort: true,
    },
    test: {
      // Logic runs in Node; screens (*.test.tsx) run in jsdom with Testing Library.
      projects: [
        {
          extends: true,
          test: { name: "logica", include: ["src/**/*.test.ts"], environment: "node" },
        },
        {
          extends: true,
          test: {
            name: "pantallas",
            include: ["src/**/*.test.tsx"],
            environment: "jsdom",
            setupFiles: ["src/test/setup.ts"],
            testTimeout: 15_000,
          },
        },
      ],
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/**/*.test.{ts,tsx}", "src/**/*.d.ts", "src/test/**"],
        reporter: ["text-summary", "html"],
        // Line coverage floor: raise it when coverage goes up, never lower it to pass a task.
        thresholds: { lines: 68 },
      },
    },
    build: {
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks: getManualChunk,
        },
      },
    },
  };
})
