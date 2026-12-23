export const GEOHASH_ALPHABET = "0123456789bcdefghjkmnpqrstuvwxyz";

export function geohashToBits(geohash: string) {
  const sentinel = "zzz";
  const gh = geohash && geohash.length > 0 ? geohash : sentinel;

  return gh
    .split("")
    .map((ch) => GEOHASH_ALPHABET.indexOf(ch).toString(2).padStart(5, "0"))
    .join("");
}

export function bitsToGeohash(bits: string) {
  let out = "";
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5);
    const idx = parseInt(chunk, 2);
    out += GEOHASH_ALPHABET[idx];
  }
  return out;
}
