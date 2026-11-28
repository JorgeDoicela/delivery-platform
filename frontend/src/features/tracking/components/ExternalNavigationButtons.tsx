'use client';

import { ExternalLink, Navigation } from 'lucide-react';
import type { DeliveryNavigationLinks } from '../lib/navigationLinks';

interface ExternalNavigationButtonsProps {
  links: DeliveryNavigationLinks;
}

export function ExternalNavigationButtons({ links }: ExternalNavigationButtonsProps) {
  const buttons = [
    {
      key: 'google-maps',
      label: 'Google Maps',
      href: links.googleMapsUrl,
      icon: ExternalLink,
      iconClass: 'text-sky-500',
    },
    {
      key: 'waze',
      label: 'Waze',
      href: links.wazeUrl,
      icon: Navigation,
      iconClass: 'text-cyan-500',
    },
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-3">
      {buttons.map(({ key, label, href, icon: Icon, iconClass }) =>
        href ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 min-h-[44px] bg-surface-canvas hover:bg-surface-card-hover text-text-strong font-bold uppercase tracking-wider py-3 px-4 rounded-full text-xs transition-colors border border-surface-border active:scale-95"
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconClass}`} />
            <span>{label}</span>
          </a>
        ) : (
          <button
            key={key}
            type="button"
            disabled
            className="flex items-center justify-center gap-2 min-h-[44px] bg-surface-canvas text-text-muted font-bold uppercase tracking-wider py-3 px-4 rounded-full text-xs border border-surface-border opacity-50 cursor-not-allowed"
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        )
      )}
    </div>
  );
}
