import type { RefObject } from "react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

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

function cancel(pending: RefObject<HTMLImageElement | null>) {
  if (pending.current) {
    URL.revokeObjectURL(pending.current.src);
    pending.current = null;
  }
}

/** Keep the current tile visible until its replacement has loaded. Each
 * request owns a blob URL, even when another file wins the race. */
export function useTile() {
  const [tile, setTile] = useState(SAMPLE);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<HTMLImageElement | null>(null);

  useEffect(
    () => () => {
      cancel(pending);
    },
    []
  );
  useEffect(
    () => () => {
      if (tile !== SAMPLE) {
        URL.revokeObjectURL(tile.src);
      }
    },
    [tile]
  );

  function showSample() {
    cancel(pending);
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
    cancel(pending);
    setNotice("");
    setError("");
    if (!IMAGE_TYPES.includes(file.type)) {
      setError(`Choose a JPG, PNG or WebP image. Couldn’t open ${file.name}.`);
      return;
    }

    const image = new Image();
    pending.current = image;
    setNotice(`Opening ${file.name}…`);
    image.addEventListener("load", () => {
      if (pending.current !== image) {
        return;
      }
      pending.current = null;
      setTile({
        height: image.naturalHeight,
        name: file.name,
        src: image.src,
        width: image.naturalWidth,
      });
      setNotice(count > 1 ? `Opened the first of ${count} files.` : "");
    });
    image.addEventListener("error", () => {
      if (pending.current === image) {
        cancel(pending);
        setNotice("");
        setError(`Couldn’t read ${file.name}. Try exporting the image again.`);
      }
    });
    image.src = URL.createObjectURL(file);
  }

  const dragging = useFileEvents(openFiles);
  return { dragging, error, notice, openFiles, showSample, tile };
}
