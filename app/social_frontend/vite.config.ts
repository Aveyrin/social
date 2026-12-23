import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";
import { cpSync, readFile } from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";

function openMojiAssets(): Plugin {
  const directory = fileURLToPath(new URL("./node_modules/openmoji/color/svg", import.meta.url));
  let serverBuild = false;
  return {
    name: "openmoji-assets",
    configResolved(config) {
      serverBuild = !!config.build.ssr;
    },
    configureServer(server) {
      server.middlewares.use("/openmoji", (request, response, next) => {
        const match = /^\/([0-9A-F]{1,6}(?:-[0-9A-F]{1,6})*)\.svg$/.exec(request.url ?? "");
        if (!match) return next();
        readFile(path.join(directory, `${match[1]}.svg`), (error, data) => {
          if (error) {
            if (error.code === "ENOENT") {
              response.statusCode = 404;
              response.end("OpenMoji not found");
            } else next(error);
            return;
          }
          response.setHeader("Content-Type", "image/svg+xml");
          response.end(data);
        });
      });
    },
    writeBundle(output) {
      if (serverBuild) return;
      if (!output.dir) throw new Error("OpenMoji output directory is unavailable");
      cpSync(directory, path.join(output.dir, "openmoji"), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), openMojiAssets()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
