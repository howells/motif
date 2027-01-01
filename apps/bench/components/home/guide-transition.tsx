/** The picture on this page that each command's guide shows too, by a part of
 * its file path. A command belongs here only when both pages draw it. */
const PICTURES = {
  animate: "video/poster",
  cutout: "showcase/nobg-trim",
  material: "materials/basecolor",
  mesh: "showcase/rigged-trim",
  reframe: "expand/interior-square",
  relight: "showcase/light-split",
  restore: "showcase/restore-split",
  restyle: "restyle/room",
  sheet: "showcase/contact-sheet",
  "try-on": "try-on/dressed",
  upscale: "showcase/cup-1440",
  vary: "vase/vary-1",
};

/** Names the shared picture as the reader leaves for its guide, or comes back
 * from it, so the view transition (site.css) moves it between the two. A
 * picture off screen or not yet loaded is left to the page's fade. Guides name
 * theirs in `apps/docs/components/Logo.astro`. */
const SCRIPT = `(() => {
  const pictures = ${JSON.stringify(PICTURES)};
  const name = (url, transition) => {
    const command = new URL(url).pathname.match(/^\\/docs\\/commands\\/([\\w-]+)\\/?$/)?.[1];
    const part = pictures[command];
    if (!part) return;
    const image = [...document.images].find((candidate) => {
      const box = candidate.getBoundingClientRect();
      return (
        decodeURIComponent(candidate.currentSrc).includes(part) &&
        candidate.complete && box.width > 0 && box.bottom > 0 && box.top < innerHeight
      );
    });
    if (!image) return;
    // The whole plate, so its blurred placeholder travels too, not stays behind.
    const frame = image.closest(".home-plate") ?? image;
    frame.style.viewTransitionName = "motif-picture";
    const clear = () => { frame.style.viewTransitionName = ""; };
    transition.finished.then(clear, clear);
  };
  addEventListener("pageswap", (event) => {
    if (event.viewTransition) name(event.activation.entry.url, event.viewTransition);
  });
  addEventListener("pagereveal", (event) => {
    const from = window.navigation?.activation?.from;
    if (event.viewTransition && from) name(from.url, event.viewTransition);
  });
})();`;

/** Guides are prerendered as the pointer or finger reaches their link, so the
 * picture is already there when the page arrives. */
const RULES = JSON.stringify({
  prerender: [
    { eagerness: "moderate", where: { href_matches: "/docs/commands/*" } },
  ],
});

export function GuideTransition() {
  return (
    <>
      {/* oxlint-disable-next-line react/no-danger, react-doctor/no-danger -- a fixed script of our own, which has to run before the first frame */}
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
      <script
        // oxlint-disable-next-line react/no-danger, react-doctor/no-danger -- fixed JSON of our own
        dangerouslySetInnerHTML={{ __html: RULES }}
        type="speculationrules"
      />
    </>
  );
}
