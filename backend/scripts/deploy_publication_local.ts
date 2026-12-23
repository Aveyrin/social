import { network } from "hardhat";
import {
  DEFAULT_SCHEMA, decodeFields, encodeFields, genomeBankLayout, validatePublicationSchema,
} from "../../app/social_frontend/src/schema/publication.js";

const connection = await network.connect();
if (connection.networkName !== "localhost") {
  throw new Error("This demonstration script only runs against the localhost network");
}
const { viem } = connection;
const client = await viem.getPublicClient();
if (await client.getChainId() !== 31337) {
  throw new Error("Refusing to run: localhost is not the expected Hardhat chain 31337");
}
const { schema } = validatePublicationSchema({ ...DEFAULT_SCHEMA, discoveryIndex: "genome-banks-v2" });
const layout = genomeBankLayout(schema);
const feed = await viem.deployContract("MockAggregator", [200_000_000_000n]);
const contract = await viem.deployContract("GenomePublication", [
  JSON.stringify(schema), 0n, feed.address, 31536000n,
  "0x0000000000000000000000000000000000000000",
  layout.genome.fields, layout.attributes.fields, layout.genome.bits,
  layout.attributes.bits, schema.geohash, schema.hometown === true,
]);
const genome = encodeFields(schema.genome, { type: ["Social"] }, "dpz");
const attributes = encodeFields(schema.attributes, {}, schema.hometown ? "" : undefined);
await contract.write.publish([genome, attributes, "local-demo.01", ""]);
const stored = await contract.read.getProfile([0n]);
const decoded = decodeFields(schema.genome, stored.genome, schema.geohash);
if (decoded.geohash !== "dpz" || decoded.selections.type[0] !== "Social") {
  throw new Error("Local round-trip validation failed");
}
console.log(`Local publication contract: ${contract.address}`);
console.log(`Local mock USD price feed: ${feed.address}`);
console.log("Chain: 31337; fee: 0 ETH; sample profiles: 1");
console.log("Add this address under Local Hardhat in the application.");
