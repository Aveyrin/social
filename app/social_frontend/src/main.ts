import { ViteSSG } from "vite-ssg";
import App from "./App.vue";
import "./style.css";

import PrimeVue from "primevue/config";
import StyleClass from "primevue/styleclass";

import routes from "./router/routes";

export const createApp = ViteSSG(App, {
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    return to.hash ? { el: to.hash, top: 24 } : { top: 0 };
  },
}, ({ app }) => {
  app.use(PrimeVue, { unstyled: true });
  app.directive("styleclass", StyleClass);
});
