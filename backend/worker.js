import { translate } from "./api.js";
export default {
  fetch(request, env) {
    return translate(request, env);
  },
};
