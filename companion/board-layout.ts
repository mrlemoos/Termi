import type { Rect } from './island';

export function sessionBoardLayout(count: number, available = { width: 720, height: 720 }) {
  const width = Math.min(480, available.width - 32);
  const compact = available.height < 520;
  const padding = compact ? 16 : 20;
  const row = compact ? 56 : 64;
  const gap = compact ? 6 : 8;
  const headerHeight = compact ? 50 : 68;
  const detailHeight = compact ? 144 : 184;
  const footerHeight = compact ? 32 : 44;
  const fixed = padding * 2 + headerHeight + 12 + detailHeight + footerHeight;
  const rowsPerPage = Math.max(1, Math.min(3, Math.floor((available.height - 32 - fixed - 24) / (row + gap))));
  const rows = Math.min(rowsPerPage, Math.max(1, count));
  const paginated = count > rowsPerPage;
  const height = fixed + rows * (row + gap) + (paginated ? 24 : 0);
  let top = padding;
  const rect = (x: number, offset: number, w: number, h: number): Rect => ({ x, y: height - offset - h, width: w, height: h });
  const header = rect(padding + 2, top, width - padding * 2 - 40, 28);
  const subtitle = rect(padding + 2, top + 32, width - padding * 2 - 40, 20);
  const close = rect(width - padding - 28, top + 2, 28, 28);
  top += headerHeight;
  const sessionRows = Array.from({ length: rows }, (_, i) => rect(padding, top + i * (row + gap), width - padding * 2, row));
  top += rows * (row + gap);
  const previous = rect(width - padding - 60, top, 28, paginated ? 24 : 0);
  const next = rect(width - padding - 28, top, 28, paginated ? 24 : 0);
  const page = rect(padding + 2, top, width - padding * 2 - 80, paginated ? 20 : 0);
  top += paginated ? 24 : 0;
  top += 12;
  const request = rect(padding, top, width - padding * 2, detailHeight);
  const info = rect(padding + 16, top + 12, width - padding * 2 - 32, 24);
  const preview = rect(padding + 16, top + 44, width - padding * 2 - 32, detailHeight - 100);
  const allow = rect(width - padding - 16 - 128, top + detailHeight - 46, 128, 34);
  const deny = rect(allow.x - 100, top + detailHeight - 46, 92, 34);
  const message = rect(padding + 2, height - padding - 28, width - padding * 2 - 160, 24);
  const focus = rect(width - padding - 144, height - padding - 32, 144, 32);
  return { width, height, rowsPerPage, header, subtitle, close, sessionRows, previous, next, page, request, info, preview, message, allow, deny, focus };
}
