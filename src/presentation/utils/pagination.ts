/** The page to show: never past the last page (after a filter leaves fewer pages) nor before the first. */
export const clampPage = (page: number, totalPages: number): number =>
  Math.max(1, Math.min(page, Math.max(1, totalPages)));
