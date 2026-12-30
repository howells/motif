import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";
import sharp from "sharp";

export const alt =
  "Motif seamless texture checker: a limestone wall tile repeated, with one tile outlined";

export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

const TILE = 400;
const WALL = 460;
const TOP = (WALL - TILE) / 2;

async function OpenGraphImage() {
  const [faculty, still] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/FacultyGlyphic-Regular.ttf")),
    readFile(join(process.cwd(), "public/demo/tile/wall.jpg")),
  ]);

  const tile = await sharp(still).resize(TILE, TILE).toBuffer();

  // Centre one whole tile, with a little of the repeats above and below.
  const wall = await sharp({
    create: {
      background: "#faf9f7",
      channels: 3,
      height: WALL,
      width: size.width,
    },
  })
    .composite([{ input: tile, tile: true, gravity: "centre" }])
    .jpeg({ quality: 90 })
    .toBuffer();

  return new ImageResponse(
    <div
      style={{
        background: "#faf9f7",
        color: "#1c1b1a",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Faculty Glyphic",
        height: "100%",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", height: WALL, position: "relative" }}>
        {/* oxlint-disable-next-line next/no-img-element -- Satori */}
        <img
          alt=""
          height={WALL}
          src={`data:image/jpeg;base64,${wall.toString("base64")}`}
          width={1200}
        />
        <div
          style={{
            border: "3px solid #fff",
            boxShadow: "0 0 0 2px rgba(0,0,0,0.6)",
            display: "flex",
            height: TILE,
            left: TILE,
            position: "absolute",
            top: TOP,
            width: TILE,
          }}
        />
      </div>
      <div
        style={{
          alignItems: "center",
          display: "flex",
          flex: 1,
          justifyContent: "space-between",
          padding: "0 60px",
        }}
      >
        <div style={{ fontSize: 66, letterSpacing: "-0.03em" }}>
          Seamless texture checker
        </div>
        <div style={{ fontSize: 48, letterSpacing: "-0.03em" }}>Motif</div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        {
          data: faculty,
          name: "Faculty Glyphic",
          style: "normal",
          weight: 400,
        },
      ],
    }
  );
}

export default OpenGraphImage;
