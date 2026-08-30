"use client";

/** next/link stand-in for the artifact preview: hash-based anchors. */
import { forwardRef, type AnchorHTMLAttributes } from "react";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

const Link = forwardRef<HTMLAnchorElement, Props>(function Link(
  { href, children, ...rest },
  ref,
) {
  return (
    <a
      ref={ref}
      href={`#${href}`}
      onClick={() => {
        // Anchor default handles the hash change; just reset scroll.
        requestAnimationFrame(() => window.scrollTo(0, 0));
      }}
      {...rest}
    >
      {children}
    </a>
  );
});

export default Link;
