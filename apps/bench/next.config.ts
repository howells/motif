import type { NextConfig } from "next";

/** The docs site's own Vercel project (`apps/docs`). */
const DOCS_ORIGIN = "https://motif-docs.vercel.app";

const nextConfig: NextConfig = {
  // The compiler memoizes components itself, which is why this app no longer
  // writes useMemo or useCallback by hand.
  reactCompiler: true,
  // The docs are their own Blume project, served here under /docs.
  async rewrites() {
    return [
      { destination: `${DOCS_ORIGIN}/docs`, source: "/docs" },
      { destination: `${DOCS_ORIGIN}/docs/:path*`, source: "/docs/:path*" },
      {
        destination: `${DOCS_ORIGIN}/docs/.well-known/agent-skills/:path*`,
        source: "/.well-known/agent-skills/:path*",
      },
      { destination: `${DOCS_ORIGIN}/docs/llms.txt`, source: "/llms.txt" },
      {
        destination: `${DOCS_ORIGIN}/docs/llms-full.txt`,
        source: "/llms-full.txt",
      },
    ];
  },
  // The pages the docs replaced. Two catalogue ids have no page of their own
  // in the docs: `series run` lives on `series`, and the error codes on the
  // agents page.
  async redirects() {
    return [
      { destination: "/docs/commands", permanent: true, source: "/commands" },
      {
        destination: "/docs/commands/series",
        permanent: true,
        source: "/commands/series-run",
      },
      {
        destination: "/docs/agents",
        permanent: true,
        source: "/commands/errors",
      },
      {
        destination: "/docs/commands/:id",
        permanent: true,
        source: "/commands/:id",
      },
      {
        destination: "/docs/looks-and-moods",
        permanent: true,
        source: "/looks",
      },
      { destination: "/docs/setup", permanent: true, source: "/setup" },
    ];
  },
};

export default nextConfig;
