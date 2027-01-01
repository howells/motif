import type { defineConfig } from "blume";

type AstroIntegration = NonNullable<
  Parameters<typeof defineConfig>[0]["integrations"]
>[number];

/** A command's guide shares its result picture with the homepage example
 * (`apps/bench/components/home/guide-transition.tsx`). Name it on the way in
 * from there, or back, so theme.css's view transition moves it. The first
 * frame waits for the pictures to be parsed, or there is nothing to name. In
 * the head, so it is listening before that frame. */
const SCRIPT = `(() => {
  if (window.motifPicture) return;
  window.motifPicture = true;
  const expect = document.createElement("link");
  expect.rel = "expect";
  expect.href = "#docs-pictures-end";
  expect.setAttribute("blocking", "render");
  document.head.append(expect);
  const name = (url, transition) => {
    if (new URL(url).pathname !== "/") return;
    const image = [
      ...(document.querySelector(".docs-pictures")?.querySelectorAll("img") ?? []),
    ].at(-1);
    if (!image?.complete || !image.naturalWidth) return;
    const box = image.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= innerHeight) return;
    image.style.viewTransitionName = "motif-picture";
    const clear = () => { image.style.viewTransitionName = ""; };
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

export const guideTransition: AstroIntegration = {
  hooks: {
    "astro:config:setup": ({ injectScript }) => {
      injectScript("head-inline", SCRIPT);
    },
  },
  name: "motif-guide-transition",
};
