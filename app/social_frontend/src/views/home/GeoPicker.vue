<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import "ol/ol.css";
import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import XYZ from "ol/source/XYZ";
import { fromLonLat, toLonLat } from "ol/proj";
import ngeohash from "ngeohash";
import Polygon from "ol/geom/Polygon";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import { Style, Fill, Stroke, Circle as CircleStyle } from "ol/style";

const props = withDefaults(
  defineProps<{ geohash?: string; viewOnly?: boolean }>(),
  { geohash: "", viewOnly: false },
);
const emit = defineEmits<{ "update:geohash": [value: string] }>();
const target = ref<HTMLElement | null>(null);
const geohashSelection = ref("");
const lat = ref<number | null>(null);
const lon = ref<number | null>(null);
const vectorSource = new VectorSource();
const mapLatitudeLimit = 85.05112878;
const latitudeRange = computed(() =>
  /^[0123456789bcdefghjkmnpqrstuvwxyz]{3}$/.test(props.geohash)
    ? ngeohash.decode_bbox(props.geohash)
    : null,
);
const outsideMap = computed(
  () =>
    latitudeRange.value !== null &&
    (latitudeRange.value[0] >= mapLatitudeLimit ||
      latitudeRange.value[2] <= -mapLatitudeLimit),
);
const clippedMap = computed(
  () =>
    latitudeRange.value !== null &&
    (latitudeRange.value[0] < -mapLatitudeLimit ||
      latitudeRange.value[2] > mapLatitudeLimit),
);
let map: Map | undefined;

function showArea(hash: string, point?: number[]) {
  vectorSource.clear();
  if (!map || !/^[0123456789bcdefghjkmnpqrstuvwxyz]{3}$/.test(hash)) return;
  const [minLat, minLon, maxLat, maxLon] = ngeohash.decode_bbox(hash);
  if (minLat >= mapLatitudeLimit || maxLat <= -mapLatitudeLimit) return;
  const south = Math.max(minLat, -mapLatitudeLimit);
  const north = Math.min(maxLat, mapLatitudeLimit);
  const polygon = new Feature({
    geometry: new Polygon([
      [
        [minLon, south],
        [minLon, north],
        [maxLon, north],
        [maxLon, south],
        [minLon, south],
      ].map((coordinate) => fromLonLat(coordinate)),
    ]),
  });
  polygon.setStyle(
    new Style({
      stroke: new Stroke({ color: "rgba(59, 130, 246, 0.9)", width: 2 }),
      fill: new Fill({ color: "rgba(59, 130, 246, 0.15)" }),
    }),
  );
  vectorSource.addFeature(polygon);
  if (point) {
    const marker = new Feature({ geometry: new Point(point) });
    marker.setStyle(
      new Style({
        image: new CircleStyle({
          radius: 6,
          fill: new Fill({ color: "#860e0e" }),
          stroke: new Stroke({ color: "#ffffff", width: 2 }),
        }),
      }),
    );
    vectorSource.addFeature(marker);
  }
  map.getView().fit(polygon.getGeometry()!.getExtent(), {
    padding: [50, 50, 50, 50],
    duration: 300,
    maxZoom: 16,
  });
}

function selectPoint(coordinate: number[]) {
  const [lonVal, latVal] = toLonLat(coordinate);
  const hash = ngeohash.encode(latVal, lonVal, 3);
  geohashSelection.value = hash;
  lat.value = latVal;
  lon.value = lonVal;
  showArea(hash, coordinate);
  emit("update:geohash", hash);
}

function selectCenter() {
  const center = map?.getView().getCenter();
  if (center) selectPoint(center);
}

onMounted(() => {
  if (!target.value) throw new Error("Map target is unavailable");
  map = new Map({
    target: target.value,
    layers: [
      new TileLayer({
        source: new XYZ({
          url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        }),
      }),
      new VectorLayer({ source: vectorSource }),
    ],
    view: new View({ center: fromLonLat([-81.921, 41.484]), zoom: 12 }),
  });
  geohashSelection.value = props.geohash.toLowerCase();
  showArea(geohashSelection.value);
  if (!props.viewOnly)
    map.on("click", (event) => selectPoint(event.coordinate));
});

watch(
  () => props.geohash,
  (value) => {
    const hash = value.toLowerCase();
    if (hash === geohashSelection.value) return;
    geohashSelection.value = hash;
    lat.value = null;
    lon.value = null;
    showArea(hash);
  },
);

onBeforeUnmount(() => {
  map?.setTarget(undefined);
  map?.dispose();
});
</script>

<template>
  <div class="w-full">
    <div
      v-show="!viewOnly || !outsideMap"
      ref="target"
      class="location-map w-full rounded-lg border border-white/20"
      role="application"
      :aria-label="
        viewOnly
          ? `Map of approximate location ${geohash}`
          : 'Map for choosing an approximate location'
      "
      tabindex="0"
      @keydown.enter.self.prevent="!viewOnly && selectCenter()"
      @keydown.space.self.prevent="!viewOnly && selectCenter()"
    ></div>
    <p v-if="viewOnly && outsideMap" class="app-notice mt-2">
      This polar area is outside the map's displayable range.
    </p>
    <p v-else-if="viewOnly" class="app-muted mt-2">
      The highlighted area is approximate, not an exact location. Map tiles are
      requested from OpenStreetMap.<span v-if="clippedMap">
        The map clips the edge nearest the pole.</span
      >
    </p>
    <p v-else class="app-muted opacity-30 mt-2">
      Click the map to select an area, or focus it, use the arrow keys to move,
      and press Enter to select the center.
    </p>
    <p class="app-muted mt-2">
      Map data &copy;
      <a
        class="app-link"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        >OpenStreetMap contributors</a
      >.
    </p>
    <div v-if="lat !== null && lon !== null" class="app-muted mt-2">
      Selected point (not published): {{ lat }}, {{ lon }}
    </div>
  </div>
</template>

<style scoped>
.location-map {
  height: 400px;
  overflow: hidden;
  background: #222;
}
@media (max-width: 640px) {
  .location-map {
    height: 320px;
  }
}
</style>
