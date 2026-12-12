const catalogPaths = ["/product/*", "/search", "/search/*"];

const catalogRules = JSON.stringify({
  prefetch: [{
    eagerness: "conservative",
    where: {
      and: [
        { or: catalogPaths.map(pathname => ({ href_matches: { pathname, search: "" } })) },
        { not: { selector_matches: ".no-prerender, [rel~=nofollow], [download]" } },
      ],
    },
  }],
});

export function SpeculationRules() {
  return (
    <script
      type="speculationrules"
      dangerouslySetInnerHTML={{ __html: catalogRules }}
    />
  );
}
