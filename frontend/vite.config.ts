import { defineConfig, type Plugin } from "vite";
import wails from "@wailsio/runtime/plugins/vite";

// The built pages may load only what ships with the app, plus album artwork from Apple's
// image servers. The dev server is left alone: hot reloading needs more room than this.
const contentPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.mzstatic.com",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const lockDown: Plugin = {
  name: "honeycrisp-content-policy",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: contentPolicy }, injectTo: "head-prepend" },
  ],
};

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
  },
  build: {
    target: "chrome120",
    rollupOptions: {
      // One page per window: the panel, the bar on the taskbar, and Settings.
      input: { panel: "index.html", bar: "bar.html", settings: "settings.html" },
    },
  },
  plugins: [wails("./bindings"), lockDown],
});
