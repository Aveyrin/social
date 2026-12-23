import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("createHashBank", (m) => {
  const genesis = m.contractAt(
    "AveyrinGenesis",
    "0x70A06A14c7537509a2536DFed62F622C494F557c", // @AMOY
  );

  const _id =
    "0x0000000000000000000000000000000000000000000000000000000000000000";
  const myID_1 =
    "0x1111111111111111111111111111111111111111111111111111111111111111";
  const myID_2 = "0x22222222222222222222222222222222"; // bytes16 = 32 hex chars
  const _attributes =
    "0x3333333333333333333333333333333333333333333333333333333333333333";

  m.call(genesis, "createHashBank", [_id, myID_1, myID_2, _attributes]);

  return { genesis };
});
