import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const GenesisModule = buildModule("AveyrinGenesisModule", (m) => {
  // Amoy POL/USD Price Feed
  const priceFeedAddress = "0x001382149eBa3441043c1c66972b4772963f5D43";

  const genesis = m.contract("AveyrinGenesis", [priceFeedAddress]);

  return { genesis };
});

export default GenesisModule;
