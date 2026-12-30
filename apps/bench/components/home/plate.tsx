import { getImageProps } from "next/image";

import { FadeImage } from "@/components/home/fade-image";
import type { MomentKind } from "@/components/home/moment";
import { Moment } from "@/components/home/moment";
import type { CustomProperties } from "@/components/home/span";
import { placeholderOf } from "@/lib/site/home/placeholders";
import type { ImageRef } from "@/lib/site/home/types";

/** The box a picture is cropped into: the design's ratio on desktop and,
 * where the phone board crops it differently, on the phone. Crops are centred
 * unless a position moves them. */
export interface Crop {
  /** `object-position` on the phone, e.g. `"62% 50%"`, when it differs. */
  readonly phonePosition?: string;
  /** Width / height on the phone, when it differs. */
  readonly phoneRatio?: string;
  /** `object-position`. Centred when omitted. */
  readonly position?: string;
  /** Width / height on desktop, e.g. `"1320 / 744"`. */
  readonly ratio: string;
}

/** The crop, and the placeholder the box shows until the picture arrives:
 * the picture itself, blurred, or the phone's own picture on a phone. */
function plateStyle(
  crop: Crop,
  image: ImageRef,
  phone: ImageRef | undefined
): CustomProperties {
  const style: Record<`--${string}`, string> = { "--ratio": crop.ratio };

  if (crop.phoneRatio !== undefined) {
    style["--ratio-phone"] = crop.phoneRatio;
  }

  if (crop.position !== undefined) {
    style["--position"] = crop.position;
  }

  if (crop.phonePosition !== undefined) {
    style["--position-phone"] = crop.phonePosition;
  }

  const placeholder = placeholderOf(image.src);

  if (placeholder !== undefined) {
    style["--placeholder"] = placeholder;
  }

  const phonePlaceholder =
    phone === undefined ? undefined : placeholderOf(phone.src);

  if (phonePlaceholder !== undefined) {
    style["--placeholder-phone"] = phonePlaceholder;
  }

  return style;
}

/** One picture, or two where the phone has its own (art direction): the
 * browser fetches one of them, never both. */
function Picture({
  eager,
  image,
  phone,
  sizes,
}: {
  readonly eager?: boolean;
  readonly image: ImageRef;
  readonly phone?: ImageRef;
  readonly sizes: string;
}) {
  const { props } = getImageProps({
    ...(phone ?? image),
    fetchPriority: eager === true ? "high" : undefined,
    loading: eager === true ? "eager" : "lazy",
    sizes,
  });

  const img =
    eager === true ? (
      // oxlint-disable-next-line next/no-img-element, react-doctor/nextjs-no-img-element -- the props come from getImageProps, so the file is optimised; a <picture> needs a bare <img>
      <img {...props} alt={props.alt} />
    ) : (
      <FadeImage {...props} alt={props.alt} />
    );

  if (phone === undefined) {
    return img;
  }

  return (
    <picture>
      <source
        media="(width >= 64rem)"
        sizes={sizes}
        srcSet={getImageProps({ ...image, sizes }).props.srcSet}
      />
      {img}
    </picture>
  );
}

/** The picture before the edit has nothing to add to the result's own
 * description. */
function silent(image: ImageRef): ImageRef {
  return { ...image, alt: "" };
}

/** A picture in a box of a fixed ratio, served through Next's image
 * pipeline. The box shows the picture blurred until it loads, then the
 * picture fades in over the blur and settles. Lazy unless `eager`, which is
 * for the first screen only and never waits to fade. With a `phone` image
 * the phone gets that file instead. With a `moment` the plate shows its edit
 * happening as the reader reaches it, starting from the `before` picture
 * where the moment needs one. */
export function Plate({
  before,
  crop,
  eager,
  image,
  moment,
  phone,
  phoneBefore,
  sizes,
}: {
  readonly before?: ImageRef;
  readonly crop: Crop;
  readonly eager?: boolean;
  readonly image: ImageRef;
  readonly moment?: MomentKind;
  readonly phone?: ImageRef;
  readonly phoneBefore?: ImageRef;
  /** The `sizes` attribute for every file; build it with `imageSizes`. */
  readonly sizes: string;
}) {
  const style = plateStyle(crop, image, phone);

  const contents = (
    <>
      <div aria-hidden="true" className="home-placeholder" />
      <Picture eager={eager} image={image} phone={phone} sizes={sizes} />
      {before === undefined ? null : (
        <div aria-hidden="true" className="home-before">
          <Picture
            image={silent(before)}
            phone={phoneBefore === undefined ? undefined : silent(phoneBefore)}
            sizes={sizes}
          />
        </div>
      )}
    </>
  );

  return moment === undefined ? (
    <div className="home-plate" style={style}>
      {contents}
    </div>
  ) : (
    <Moment className="home-plate" kind={moment} style={style}>
      {contents}
    </Moment>
  );
}
