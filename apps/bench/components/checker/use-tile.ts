import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { Tile } from "@/lib/site/checker";
import { IMAGE_TYPES, SAMPLE } from "@/lib/site/checker";

/** Only file drops are handled. A drop just outside the preview should
 * still load the image rather than navigate the browser to it. */
function useFileEvents(onFiles: (files: FileList) => void) {
  const [dragging, setDragging] = useState(false);
  const open = useEffectEvent(onFiles);

  useEffect(() => {
    function over(event: DragEvent) {
      if (event.dataTransfer?.types.includes("Files") === true) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDragging(true);
      }
    }

    function leave(event: DragEvent) {
      if (event.relatedTarget === null) {
        setDragging(false);
      }
    }

    function drop(event: DragEvent) {
      setDragging(false);

      if (event.dataTransfer && event.dataTransfer.files.length > 0) {
        event.preventDefault();
        open(event.dataTransfer.files);
      }
    }

    function paste(event: ClipboardEvent) {
      if (event.clipboardData && event.clipboardData.files.length > 0) {
        event.preventDefault();
        open(event.clipboardData.files);
      }
    }

    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);

    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, []);

  return dragging;
}

/** The same cleanup stops a pending read or releases a finished preview. */
function loadTile(
  file: File,
  onLoad: (tile: Tile) => void,
  onError: () => void
) {
  const image = new Image();
  const src = URL.createObjectURL(file);

  function loaded() {
    onLoad({
      height: image.naturalHeight,
      name: file.name,
      src,
      width: image.naturalWidth,
    });
  }

  image.addEventListener("load", loaded);
  image.addEventListener("error", onError);
  image.src = src;

  return () => {
    image.removeEventListener("load", loaded);
    image.removeEventListener("error", onError);
    URL.revokeObjectURL(src);
  };
}

/** Keep the current tile visible until its replacement has loaded. */
export function useTile() {
  const [tile, setTile] = useState(SAMPLE);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<(() => void) | null>(null);
  const active = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      pending.current?.();
      active.current?.();
    },
    []
  );

  function showSample() {
    pending.current?.();
    pending.current = null;
    active.current?.();
    active.current = null;
    setTile(SAMPLE);
    setNotice("");
    setError("");
  }

  function openFiles(files: FileList) {
    const file = files.item(0);

    if (!file) {
      return;
    }

    const count = files.length;
    pending.current?.();
    pending.current = null;
    setNotice("");
    setError("");

    if (!IMAGE_TYPES.includes(file.type)) {
      setError(`Choose a JPG, PNG or WebP image. Couldn’t open ${file.name}.`);

      return;
    }

    setNotice(`Opening ${file.name}…`);
    pending.current = loadTile(
      file,
      (next) => {
        active.current?.();
        active.current = pending.current;
        pending.current = null;
        setTile(next);
        setNotice(count > 1 ? `Opened the first of ${count} files.` : "");
      },
      () => {
        pending.current?.();
        pending.current = null;
        setNotice("");
        setError(`Couldn’t read ${file.name}. Try exporting the image again.`);
      }
    );
  }

  const dragging = useFileEvents(openFiles);

  return { dragging, error, notice, openFiles, showSample, tile };
}
