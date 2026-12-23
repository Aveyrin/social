import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const GenesisModule = buildModule("AveyrinGenesisModule", (m) => {
  const priceFeedAddress = "0xAB594600376Ec9fD91F8e885dADF0CE036862dE0";

  const genesis = m.contract("AveyrinGenesis", [priceFeedAddress]);

  return { genesis };
});

export default GenesisModule;
