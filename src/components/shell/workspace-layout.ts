/** Shared frame for the dental and clinic desks. The shell owns the outer inset. */
export const workspaceFrame =
  "flex min-h-0 min-w-0 flex-1 flex-col px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2 print:h-auto print:overflow-visible [&_.clinic-page]:!p-0";

export const compactPanels =
  "[&_section.shadow-card]:!rounded-lg [&_section.shadow-card]:!border-border [&_section.shadow-card]:!shadow-none [&_section.shadow-card]:!p-2 sm:[&_section.shadow-card]:!p-2.5";

export const scrollingWorkspace =
  "overflow-x-clip overflow-y-auto overscroll-contain md:[scrollbar-gutter:stable] [&_.clinic-page]:!gap-2.5";

export const fixedWorkspace =
  "overflow-hidden [&_.clinic-page]:h-full [&_.clinic-page]:min-h-0 [&_.clinic-page]:flex-1 [&_.clinic-page]:overflow-hidden [&_.clinic-page]:!gap-0";
