import { onRequestPost as __api_contact_ts_onRequestPost } from "C:\\Users\\edaya\\OneDrive - Amplifire\\Code\\amplytx-website\\functions\\api\\contact.ts"

export const routes = [
    {
      routePath: "/api/contact",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_contact_ts_onRequestPost],
    },
  ]