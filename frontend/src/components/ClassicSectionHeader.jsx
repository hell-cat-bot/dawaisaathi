import React from 'react';

/**
 * Section header for the Original family layout: a numbered mono overline, a serif title,
 * one quiet supporting line, and optional meta on the far right. Same rhythm for all three sections.
 */
export default function ClassicSectionHeader({ id, index, eyebrow, title, sub, right }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-2xl">
        <p className="flex items-center gap-2.5 font-mono text-xs font-medium uppercase tracking-[0.16em] text-[#68716C]">
          <span className="text-[#A9772A]">{index}</span>
          <span className="h-px w-5 bg-[#C9C1B2]" aria-hidden="true" />
          {eyebrow}
        </p>
        <h2
          id={id}
          className="mt-2 font-classic-display text-[26px] font-semibold leading-none tracking-tight text-[#18241F] sm:text-[30px]"
        >
          {title}
        </h2>
        {sub && <p className="mt-2.5 font-classic-body text-[14px] leading-relaxed text-[#68716C]">{sub}</p>}
      </div>
      {right && <div className="shrink-0 pb-0.5">{right}</div>}
    </div>
  );
}
