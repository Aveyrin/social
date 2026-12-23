/* Will later be replaced with:

const entry = await childContract.read.entries([index]) as Identity;

console.log(entry.date);
console.log(entry.hashCode2);
console.log(entry.myID.part1);
console.log(entry.myID.part2);

*/

export const mockHashBankGET = {
  async getEntry() {
    return {
      date: 1713200000n, // bigint for uint256
      myID_1:
        "0x6b6576696e2e737570657268756d616e00000000000000000000000000000000",
      myID_2: "0x00000000000000000000000000000000",
      hashCode2:
        "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd",
    };
  },

  async totalEntries() {
    return 1;
  },
};
