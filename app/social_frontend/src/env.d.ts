declare module "*.vue" {
  import { DefineComponent } from "vue";
  const component: DefineComponent<{}, {}, any>;
  export default component;
}

declare module "ngeohash" {
  const geohash: {
    encode(latitude: number, longitude: number, precision: number): string;
    decode_bbox(hash: string): [number, number, number, number];
  };
  export default geohash;
}
