import { SITE_NAME } from "@lib/constants"

/**
 * The full Construct Mitra logo (mark, lettering, helmet rule) from
 * public/brand/. "inverse" is the version for dark backgrounds, with the dark
 * parts in white. Size it by height (e.g. className="h-12 w-auto"); the width
 * follows the logo's proportions (about 1.95 : 1).
 *
 * A plain <img> rather than inline SVG: the lettering is ~9 KB of outlines,
 * better cached once by the browser than repeated in every page's HTML.
 */
const FullLogo = ({
  tone = "default",
  className,
  "data-testid": dataTestId,
}: {
  tone?: "default" | "inverse"
  className?: string
  "data-testid"?: string
}) => (
  // eslint-disable-next-line @next/next/no-img-element -- a static SVG; next/image adds nothing for it
  <img
    src={tone === "inverse" ? "/brand/logo-inverse.svg" : "/brand/logo.svg"}
    alt={SITE_NAME}
    width={1296}
    height={665}
    className={className}
    data-testid={dataTestId}
  />
)

export default FullLogo
