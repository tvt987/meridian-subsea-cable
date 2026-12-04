import type { SVGProps } from "react";

export function BrandGlobeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9.5" stroke="#06B6D4" strokeWidth="1.6" />
      <ellipse cx="12" cy="12" rx="4.5" ry="9.5" stroke="#06B6D4" strokeWidth="1.2" opacity="0.7" />
      <path d="M2.8 12H21.2" stroke="#06B6D4" strokeWidth="1.2" opacity="0.65" />
      <path d="M4.5 15.5C8.5 9.2 15.5 9.2 19.5 15.5" stroke="#10B981" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="10.8" r="1.9" fill="#22D3EE" />
    </svg>
  );
}

export function GlobeTabIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
      <ellipse cx="10" cy="10" rx="3.8" ry="8" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.5 10H17.5" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function WaveTabIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2 12L5 7L8 13L11 6L14 12L17 8L18.5 10"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RerouteTabIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <circle cx="4" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="16" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.2 8.8C8.5 5 11.5 5 13.8 8.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M6.5 11.2L13.5 11.2" stroke="currentColor" strokeWidth="1.3" strokeDasharray="2.2 2" />
    </svg>
  );
}

export function PulseExportIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M2 13H6.5L8.5 5.5L10.5 15H18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
