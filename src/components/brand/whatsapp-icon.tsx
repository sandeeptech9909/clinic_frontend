import type { SVGProps } from "react";

/** WhatsApp-style chat bubble with a phone, in the current text colour (green where used). */
export function WhatsAppIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path
        d="M12 2.75a9.25 9.25 0 0 0-8 13.9L2.75 21.25l4.72-1.22A9.25 9.25 0 1 0 12 2.75Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8.9 7.6c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .6.4l.8 1.8c.1.3 0 .5-.1.7l-.5.6c-.1.2-.2.3 0 .6.3.5.8 1.2 1.4 1.7.7.6 1.3.9 1.7 1.1.2.1.4.1.6-.1l.6-.8c.2-.2.4-.3.7-.2l1.7.8c.3.1.4.3.4.5 0 .5-.2 1.2-.7 1.6-.5.4-1.4.7-2.6.3-1.5-.5-2.8-1.4-3.8-2.5-1-1.1-1.7-2.2-2-3.3-.3-1.2.1-2 .5-2.4Z"
        fill="currentColor"
      />
    </svg>
  );
}
