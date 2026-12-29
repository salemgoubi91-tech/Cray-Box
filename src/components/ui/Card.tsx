import React from 'react';
import { Badge } from './Badge';

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={[
        'rounded-[12px] border border-[var(--cb-border)] bg-[var(--cb-surface)] text-[var(--cb-text-primary)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className = '',
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 border-b border-[var(--cb-border)] px-5 py-4 ${className}`}
    >
      <div className="min-w-0 text-start">
        <h3 className="cb-heading-sm text-[var(--cb-text-primary)]">{title}</h3>
        {subtitle && (
          <p className="cb-body-sm mt-0.5 text-[var(--cb-text-secondary)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

interface ExperienceCardPreviewProps {
  title: string;
  author: string;
  likesText: string;
  playersText: string;
  ageRating: string;
  description?: string;
  action?: React.ReactNode;
}

export function ExperienceCardPreview({
  title,
  author,
  likesText,
  playersText,
  ageRating,
  description,
  action,
}: ExperienceCardPreviewProps) {
  return (
    <Card className="overflow-hidden transition-colors duration-150 hover:border-[var(--cb-text-muted)]/50">
      <div className="relative aspect-video w-full overflow-hidden border-b border-[var(--cb-border)] bg-[#D9E8F5] dark:bg-[#192332]">
        <svg
          viewBox="0 0 640 360"
          className="h-full w-full object-cover"
          role="img"
          aria-label={title}
        >
          {/* Crisp flat sunlit courtyard architectural blocks */}
          <rect width="640" height="360" fill="currentColor" className="text-[#DCEAF6] dark:text-[#182230]" />
          <rect x="0" y="232" width="640" height="128" fill="#B7D2B0" className="dark:fill-[#223228]" />
          <rect x="190" y="218" width="260" height="16" fill="#C7D1DC" className="dark:fill-[#2B3442]" />
          <rect x="214" y="132" width="76" height="86" fill="#F2F4F8" className="dark:fill-[#262E3C]" />
          <rect x="290" y="96" width="84" height="122" fill="#E3E8F0" className="dark:fill-[#30394A]" />
          <rect x="374" y="152" width="56" height="66" fill="#F2F4F8" className="dark:fill-[#262E3C]" />
          <rect x="308" y="116" width="22" height="22" fill="#00A8C6" />
          <rect x="336" y="116" width="22" height="22" fill="#00A8C6" />
          <rect x="234" y="154" width="28" height="34" fill="#FF3B5C" />
          <circle cx="518" cy="78" r="26" fill="#F7C96B" className="dark:fill-[#C79A43]" />
          <rect x="92" y="196" width="46" height="36" fill="#D9820B" />
          <rect x="492" y="190" width="52" height="42" fill="#2B7BB9" />
        </svg>
        <div className="absolute top-3 start-3">
          <Badge variant="age">{ageRating}</Badge>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-2.5 text-start">
        <div>
          <h4 className="cb-heading-sm text-[var(--cb-text-primary)] truncate">{title}</h4>
          <p className="cb-body-sm text-[var(--cb-text-secondary)] truncate">{author}</p>
        </div>
        {description && (
          <p className="cb-body-sm text-[var(--cb-text-secondary)] line-clamp-2">{description}</p>
        )}
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="cb-label-md text-[var(--cb-text-secondary)] tabular-nums">
            <span>{likesText}</span>
            <span className="mx-1.5 text-[var(--cb-text-muted)]" aria-hidden="true">
              ·
            </span>
            <span>{playersText}</span>
          </p>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </div>
    </Card>
  );
}
