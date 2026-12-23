import Discovery from "../views/home/DiscoveryV2.vue";
import Landing from "../views/home/CreationV2.vue";
import Help from "../views/home/Help.vue";

const routes = [
  {
    path: "/",
    name: "Home",
    component: Landing,
    meta: {
      title: "Home | Aveyrin",
      description:
        "A brand that exists to empower through beauty, hope, and love. Where Hope is Power, Love is Trust, Kindness is Energy.",
    },
  },
  {
    path: "/discovery",
    name: "Discovery",
    component: Discovery,
    meta: {
      title: "Discovery | Aveyrin",
      description: "To discover content posted on the Chain.",
    },
  },
  {
    path: "/studio",
    name: "Publication Studio",
    component: () => import("../views/home/ContractStudio.vue"),
    meta: {
      title: "Publication Studio | Aveyrin",
      description: "Design a schema and deploy a publication.",
    },
  },
  {
    path: "/help",
    name: "Help",
    component: Help,
    meta: {
      title: "Help | Aveyrin",
      description: "The steps to be able to publish content.",
    },
  },
  //
  // 404 Catch All
  //
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/views/main/NotFound.vue"),
  },
];

export default routes;
