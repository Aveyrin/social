import { createEVMClient } from "@metamask/connect-evm";

export const evmClient = await createEVMClient({
  dapp: {
    name: "AveyrinSocial",
    url: window.location.href,
  },
  api: {
    supportedNetworks: {
      "0x7a69": "http://127.0.0.1:8545", // Hardhat localhost
    },
  },
});

export const provider = evmClient.getProvider();
