import type { MetadataRoute } from "next";

import { CHECKER_PATH, SITE } from "@/lib/site/content";

function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE.url }, { url: SITE.url + CHECKER_PATH }];
}

export default sitemap;
