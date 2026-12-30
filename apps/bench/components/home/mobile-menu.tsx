"use client";

import { useEffect, useRef } from "react";

import type { Link as LinkContent } from "@/lib/site/home/types";

/** Mobile disclosure menu that closes on navigation or Escape. */
export function MobileMenu({
  label,
  links,
  menuLabel,
}: {
  readonly label: string;
  readonly links: readonly LinkContent[];
  readonly menuLabel: string;
}) {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && detailsRef.current?.open === true) {
        detailsRef.current.open = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const close = () => {
    if (detailsRef.current !== null) {
      detailsRef.current.open = false;
    }
  };

  return (
    <details className="home-menu" ref={detailsRef}>
      <summary>
        <span className="sr-only">{menuLabel}</span>
        <svg aria-hidden="true" height="20" viewBox="0 0 20 20" width="20">
          <path
            d="M3 7 H17 M3 13 H17"
            fill="none"
            stroke="currentcolor"
            strokeWidth="1.5"
          />
        </svg>
      </summary>
      <nav aria-label={label} className="home-menu-list">
        <ul>
          {links.map((link) => (
            <li key={link.href}>
              <a
                className="home-link home-text"
                href={link.href}
                onClick={close}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
