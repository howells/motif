"use client";

import { useRef, useState } from "react";

import { useTile } from "@/components/checker/use-tile";
import { Grid } from "@/components/home/grid";
import type { CustomProperties } from "@/components/home/span";
import type { Tile } from "@/lib/site/checker";
import { IMAGE_TYPES, SAMPLE, repeatsAt } from "@/lib/site/checker";

interface StageProps {
  readonly centre: "tile" | "join";
  readonly dragging: boolean;
  readonly edges: boolean;
  readonly repeats: number;
  readonly tile: Tile;
}

function Stage({ centre, dragging, edges, repeats, tile }: StageProps) {
  const vars: CustomProperties = {
    "--ratio": String(tile.width / tile.height),
    "--repeats": String(repeats),
  };

  return (
    <Grid>
      <div className="tc-frame">
        <figure
          aria-label={`${tile.name} repeated, centred on ${centre === "join" ? "four corners" : "one tile"}`}
          className="tc-stage"
          data-centre={centre}
          style={vars}
        >
          <div
            className="tc-tiles"
            style={{ backgroundImage: `url("${tile.src}")` }}
          />
          {edges ? <div className="tc-tiles tc-edges" /> : null}
          {dragging ? (
            <p className="tc-drop home-headline">Drop to repeat it</p>
          ) : null}
        </figure>
      </div>
    </Grid>
  );
}

export function Preview() {
  const { dragging, error, notice, openFiles, showSample, tile } = useTile();
  const [scale, setScale] = useState(42);
  const [centre, setCentre] = useState<StageProps["centre"]>("tile");
  const [edges, setEdges] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const repeats = repeatsAt(scale);

  return (
    <>
      <Stage
        centre={centre}
        dragging={dragging}
        edges={edges}
        repeats={repeats}
        tile={tile}
      />
      <Grid className="pt-4">
        <p aria-live="polite" className="home-text tc-status">
          <bdi className="tc-name">
            {tile === SAMPLE ? `Sample · ${tile.name}` : tile.name}
          </bdi>
          <span className="text-muted">
            {tile.width} × {tile.height} px
          </span>
          {notice && <span>{notice}</span>}
        </p>
        {error && (
          <p className="home-text tc-error" role="alert">
            {error}
          </p>
        )}

        <div className="tc-controls">
          <div className="tc-files">
            <label className="tc-open home-text">
              <input
                accept={IMAGE_TYPES.join(",")}
                className="sr-only"
                onChange={(event) => {
                  if (event.target.files) {
                    openFiles(event.target.files);
                  }

                  // The same file can be opened again after an edit.
                  event.target.value = "";
                }}
                ref={input}
                type="file"
              />
              Open an image
              <span className="sr-only"> (JPG, PNG or WebP)</span>
            </label>
            {tile !== SAMPLE && (
              <button
                className="tc-quiet home-text"
                onClick={() => {
                  showSample();
                  input.current?.focus();
                }}
                type="button"
              >
                Use sample
              </button>
            )}
          </div>

          <label className="tc-scale home-text">
            <span aria-hidden="true">Repeats</span>
            <input
              aria-label="Scale from many repeats to close up"
              aria-valuetext={`${repeats.toFixed(1)} tile lengths along the short side`}
              max={100}
              min={0}
              onChange={(event) => {
                setScale(event.target.valueAsNumber);
              }}
              type="range"
              value={scale}
            />
            <span aria-hidden="true">Close up</span>
          </label>

          <fieldset className="tc-centre home-text">
            <legend className="sr-only">Centre the view on</legend>
            {(
              [
                ["tile", "One tile"],
                ["join", "Four corners"],
              ] as const
            ).map(([value, label]) => (
              <label key={value}>
                <input
                  checked={centre === value}
                  className="sr-only"
                  name="tc-centre"
                  onChange={() => {
                    setCentre(value);
                  }}
                  type="radio"
                  value={value}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>

          <label className="tc-check home-text">
            <input
              checked={edges}
              onChange={(event) => {
                setEdges(event.target.checked);
              }}
              type="checkbox"
            />
            Mark tile edges
          </label>
        </div>
      </Grid>
    </>
  );
}
