export const SIDEBAR_DEFAULT_WIDTH = 240;
export const STUDY_ROOM_DEFAULT_WIDTH = 440;

/**
 * Computes viewport-aware min/max width bounds (in px) for the left navigation sidebar
 * so it scales safely on laptops, desktops, and ultrawide monitors.
 */
export function getSidebarWidthBounds(viewportWidth = 1280) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const min = 200;
  const max = Math.max(240, Math.min(Math.round(vw * 0.3), 420));
  return { min, max };
}

/**
 * Computes viewport-aware min/max width bounds (in px) for the right Study Room panel
 * while reserving comfortable space for the center conversation pane.
 */
export function getStudyRoomWidthBounds(viewportWidth = 1280, sidebarWidth = SIDEBAR_DEFAULT_WIDTH) {
  const vw = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const occupiedSidebar = vw >= 1024 ? sidebarWidth : 0;
  const available = Math.max(360, vw - occupiedSidebar);
  const min = 300;
  const max = Math.max(320, Math.min(Math.round(available * 0.62), 760));
  return { min, max };
}

export function clampPaneWidth(width, bounds) {
  const num = Number(width);
  if (!Number.isFinite(num)) return bounds.min;
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(num)));
}
