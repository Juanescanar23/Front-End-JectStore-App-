import type { MetadataRoute } from "next";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
 
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getRequestBaseUrl();
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow:  ['/customer/*', '/checkout'],
    },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  }
}
