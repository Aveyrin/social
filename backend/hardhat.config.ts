import hardhatToolboxViemPlugin from "@nomicfoundation/hardhat-toolbox-viem";
import { defineConfig } from "hardhat/config";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatLedgerPlugin from "@nomicfoundation/hardhat-ledger";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const ledgerConfigPath = fileURLToPath(
  new URL("./ledger.config.ts", import.meta.url),
);
let myLedgerAddresses: string[] = [];
if (existsSync(ledgerConfigPath)) {
  const config = await import(pathToFileURL(ledgerConfigPath).href);
  if (
    !Array.isArray(config.myLedgerAddresses) ||
    config.myLedgerAddresses.some(
      (address: unknown) => typeof address !== "string",
    )
  ) {
    throw new Error(
      "ledger.config.ts must export a myLedgerAddresses string array",
    );
  }
  myLedgerAddresses = config.myLedgerAddresses;
}

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, hardhatEthers, hardhatLedgerPlugin],
  solidity: {
    profiles: {
      default: {
        version: "0.8.28",
        settings: {
          viaIR: true,
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
      production: {
        version: "0.8.28",
        settings: {
          viaIR: true,
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    localhost: {
      type: "http",
      url: "http://127.0.0.1:8545",
      // chainId: 1337,
    },
    hardhatMainnet: {
      type: "edr-simulated",
      chainType: "l1",
    },
    hardhatOp: {
      type: "edr-simulated",
      chainType: "op",
    },
    amoy: {
      type: "http",
      chainType: "l1",
      url: "https://polygon-amoy.drpc.org",
      ledgerAccounts: myLedgerAddresses,
    },
    polygon: {
      type: "http",
      chainType: "l1",
      url: "https://polygon.drpc.org",
      ledgerAccounts: myLedgerAddresses,
    },
  },
});
