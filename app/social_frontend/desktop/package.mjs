import {
  chmod,
  copyFile,
  cp,
  mkdir,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const output = path.join(
  project,
  "dist-desktop",
  `AveyrinSocial-${Date.now()}`,
);
await mkdir(path.dirname(output), { recursive: true });
await mkdir(output, { recursive: false });

if (process.platform === "win32" || process.platform === "darwin") {
  const site = path.join(project, "dist");
  const assets = {};
  async function collect(folder, prefix = "") {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await collect(file, key);
      else if (entry.isFile()) assets[key] = file;
    }
  }
  await collect(site);
  if (!assets["index.html"])
    throw new Error("The built site is missing index.html");
  const manifest = path.join(output, "asset-manifest.tmp");
  const config = path.join(output, "sea-config.tmp");
  const blob = path.join(output, "sea-prep.tmp");
  const executableName =
    process.platform === "win32" ? "AveyrinSocial.exe" : "AveyrinSocial";
  const executable = path.join(output, `${executableName}.tmp`);
  try {
    await writeFile(manifest, JSON.stringify(Object.keys(assets)));
    assets["__site_manifest"] = manifest;
    await writeFile(
      config,
      JSON.stringify({
        main: path.join(project, "desktop", "server.cjs"),
        output: blob,
        disableExperimentalSEAWarning: true,
        assets,
      }),
    );
    function run(command, args) {
      const result = spawnSync(command, args, { stdio: "inherit" });
      if (result.error) throw result.error;
      if (result.status !== 0)
        throw new Error(
          `Executable packaging failed with exit code ${result.status}`,
        );
    }
    run(process.execPath, ["--experimental-sea-config", config]);
    await copyFile(process.execPath, executable);
    if (process.platform === "darwin") {
      await chmod(executable, 0o755);
      run("codesign", ["--remove-signature", executable]);
    }
    const injectArgs = [
      path.join(project, "node_modules", "postject", "dist", "cli.js"),
      executable,
      "NODE_SEA_BLOB",
      blob,
      "--sentinel-fuse",
      "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
    ];
    if (process.platform === "darwin")
      injectArgs.push("--macho-segment-name", "NODE_SEA");
    run(process.execPath, injectArgs);
    if (process.platform === "darwin")
      run("codesign", ["--sign", "-", executable]);
    await rename(executable, path.join(output, executableName));
  } finally {
    for (const file of [manifest, config, blob, executable]) {
      await unlink(file).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
  console.log(
    `Desktop executable created at ${path.join(output, executableName)}`,
  );
} else {
  await cp(path.join(project, "dist"), path.join(output, "site"), {
    recursive: true,
  });
  for (const file of ["server.cjs", "Launch-Aveyrin.command"]) {
    await cp(path.join(project, "desktop", file), path.join(output, file));
  }
  console.log(`Browser launcher created at ${output}. Node.js is required.`);
  console.log("Build on Windows or macOS to create a standalone executable.");
}
