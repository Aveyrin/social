import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const executable = process.argv[2];
if (!executable) throw new Error("Provide the desktop executable path");

const child = spawn(executable, ["--no-open"], {
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "";
let failure;
let exited = false;
child.stdout.on("data", (chunk) => {
  output += chunk;
});
child.stderr.on("data", (chunk) => {
  output += chunk;
});
child.on("error", (error) => {
  failure = error;
});
const closed = new Promise((resolve) =>
  child.on("close", (code) => {
    exited = true;
    resolve(code);
  }),
);

try {
  const deadline = Date.now() + 30000;
  while (
    !output.includes("Aveyrin Social is available at") &&
    !failure &&
    !exited &&
    Date.now() < deadline
  ) {
    await delay(100);
  }
  if (failure) throw failure;
  if (exited || !output.includes("Aveyrin Social is available at")) {
    throw new Error(`Desktop executable did not start: ${output}`);
  }
  for (const route of ["/", "/discovery", "/studio"]) {
    const response = await fetch(`http://127.0.0.1:41782${route}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok)
      throw new Error(`${route} returned HTTP ${response.status}`);
    const html = await response.text();
    if (!html.includes("/assets/"))
      throw new Error(`${route} is missing the frontend assets`);
    if (
      route === "/" &&
      !/Do not include a URL that contains identifiable information/.test(html)
    ) {
      throw new Error("The photo URL privacy warning is missing");
    }
  }
  console.log(
    "Desktop executable served the creation, discovery and studio pages.",
  );
} finally {
  if (!exited) child.kill();
  await closed;
}
