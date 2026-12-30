"use client";

import { startTransition, useEffect, useRef, useState } from "react";

import { TILE_COMMAND } from "@/lib/site/checker";

export function TileCommand() {
  const [status, setStatus] = useState<"Copy" | "Copied" | "Copy failed">(
    "Copy"
  );

  const timer = useRef(0);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    []
  );

  function report(result: "Copied" | "Copy failed") {
    window.clearTimeout(timer.current);
    setStatus(result);
    timer.current = window.setTimeout(() => {
      setStatus("Copy");
    }, 2500);
  }

  function copy() {
    startTransition(async () => {
      try {
        await navigator.clipboard.writeText(TILE_COMMAND);
        report("Copied");
      } catch {
        report("Copy failed");
      }
    });
  }

  return (
    <div className="tc-command">
      <code>{TILE_COMMAND}</code>
      <button className="home-text" onClick={copy} type="button">
        <span aria-live="polite">{status}</span>
        <span className="sr-only"> command</span>
      </button>
    </div>
  );
}
