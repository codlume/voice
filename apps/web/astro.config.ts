import cloudflare from "@astrojs/cloudflare";
import stylex from "@stylexjs/unplugin";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  // The adapter otherwise binds Cloudflare Images and a sessions KV namespace, which the page never uses.
  adapter: cloudflare({ imageService: "passthrough" }),
  session: false,
  // Emit privacy.html rather than privacy/index.html, so Workers assets serve /privacy instead of redirecting to /privacy/.
  build: { format: "file", inlineStylesheets: "always" },
  vite: {
    // Motion prototypes ship scripts as files, since the CSP allows script-src 'self' and no inline code.
    build: { assetsInlineLimit: 0 },
    plugins: [stylex.vite({ useCSSLayers: true, lightningcssOptions: { minify: true } })],
  },
});
