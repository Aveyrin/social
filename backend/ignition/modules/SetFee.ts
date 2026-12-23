import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("SetUsdFee", (m) => {
  const genesis = m.contractAt(
    "AveyrinGenesis",
    "0x70A06A14c7537509a2536DFed62F622C494F557c", // @AMOY
  );

  m.call(genesis, "setUsdFee", [0n]);

  return { genesis };
});
