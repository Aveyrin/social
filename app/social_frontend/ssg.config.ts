// ssg.config.ts
import type { SSGConfig } from "vite-ssg";

export const ssgOptions: SSGConfig = {
  script: "async",
  formatting: "minify",
  path: "/style.css",
  fonts: true,
};
