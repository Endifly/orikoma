import { route } from "./router.js";
export default {
  fetch(request, env) {
    return route(request, env);
  },
};
