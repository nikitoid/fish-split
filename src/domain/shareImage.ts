import { getInitials } from '@/lib/utils';
import type { ExpenseCategoryId, Trip, TripBundle } from '../types';
import { getCategoryMeta } from './categories';
import { formatCents } from './currency';
import {
  calculateCategoryTotals,
  calculateOptimalTransfers,
  calculateParticipantSummaries,
} from './settlement';

export interface SummaryCardTransfer {
  fromName: string;
  toName: string;
  fromInitials: string;
  toInitials: string;
  amountFormatted: string;
}

export interface SummaryCardCategory {
  category: ExpenseCategoryId;
  label: string;
  amountFormatted: string;
  percentage: number;
}

export interface SummaryCardBalance {
  name: string;
  initials: string;
  paidFormatted: string;
  shareFormatted: string;
  balanceFormatted: string;
  sign: 'positive' | 'negative' | 'zero';
}

export interface TripSummaryCardData {
  title: string;
  formattedDate: string;
  participantCountLabel: string;
  totalFormatted: string;
  transfers: SummaryCardTransfer[];
  categories: SummaryCardCategory[];
  balances: SummaryCardBalance[];
}

const CYRILLIC_TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function pluralizeParticipants(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} участник`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} участника`;
  }
  return `${count} участников`;
}

function slugifyTitle(title: string): string {
  const transliterated = title
    .trim()
    .toLowerCase()
    .split('')
    .map((char) => CYRILLIC_TRANSLIT[char] ?? char)
    .join('');

  const cleaned = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  return cleaned || 'trip';
}

/** Builds a safe PNG filename for the trip summary card. */
export function buildTripImageFilename(trip: Pick<Trip, 'title' | 'date'>): string {
  const slug = slugifyTitle(trip.title);
  const safeDate = trip.date.trim().replace(/[^0-9-]+/g, '') || 'summary';
  return `fishsplit-${slug}-${safeDate}.png`;
}

/** Builds structured summary card data without payment checkboxes/statuses. */
export function buildTripSummaryCardData(
  bundle: TripBundle,
  options: { roundToWhole: boolean },
): TripSummaryCardData {
  const { trip, participants, expenses } = bundle;
  const formatOptions = { roundToWhole: options.roundToWhole };

  const activeParticipants = participants.filter((p) => !p.deleted);
  const activeExpenses = expenses.filter((e) => !e.deleted);
  const totalSpentCents = activeExpenses.reduce((sum, e) => sum + e.amountCents, 0);

  const nameById = new Map(activeParticipants.map((p) => [p.id, p.name]));

  const summaries = calculateParticipantSummaries(participants, expenses);
  const transfers = calculateOptimalTransfers(summaries, formatOptions);
  const categoryTotals = calculateCategoryTotals(expenses);

  const cardTransfers: SummaryCardTransfer[] = transfers.map((transfer) => {
    const fromName = nameById.get(transfer.fromId) ?? 'Участник';
    const toName = nameById.get(transfer.toId) ?? 'Участник';
    return {
      fromName,
      toName,
      fromInitials: getInitials(fromName),
      toInitials: getInitials(toName),
      amountFormatted: formatCents(transfer.amountCents, trip.currency, formatOptions),
    };
  });

  const cardCategories: SummaryCardCategory[] = categoryTotals.map((item) => ({
    category: item.category,
    label: getCategoryMeta(item.category).label,
    amountFormatted: formatCents(item.amountCents, trip.currency, formatOptions),
    percentage: item.percentage,
  }));

  const cardBalances: SummaryCardBalance[] = summaries.map((summary) => {
    const paidFormatted = formatCents(summary.paidCents, trip.currency, formatOptions);
    const shareFormatted = formatCents(summary.shareCents, trip.currency, formatOptions);
    const rawBalanceFormatted = formatCents(summary.balanceCents, trip.currency, formatOptions);
    const isZero =
      summary.balanceCents === 0 ||
      rawBalanceFormatted.startsWith('0 ') ||
      rawBalanceFormatted.startsWith('0,00 ');

    let sign: SummaryCardBalance['sign'] = 'zero';
    let balanceFormatted = rawBalanceFormatted;
    if (!isZero && summary.balanceCents > 0) {
      sign = 'positive';
      balanceFormatted = `+${rawBalanceFormatted}`;
    } else if (!isZero && summary.balanceCents < 0) {
      sign = 'negative';
    }

    return {
      name: summary.name,
      initials: getInitials(summary.name),
      paidFormatted,
      shareFormatted,
      balanceFormatted,
      sign,
    };
  });

  return {
    title: trip.title,
    formattedDate: formatDisplayDate(trip.date),
    participantCountLabel: pluralizeParticipants(activeParticipants.length),
    totalFormatted: formatCents(totalSpentCents, trip.currency, formatOptions),
    transfers: cardTransfers,
    categories: cardCategories,
    balances: cardBalances,
  };
}

interface CardPalette {
  canvasBg: string;
  surface1: string;
  surface2: string;
  surface3: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primarySoft: string;
  primaryBorder: string;
  amber: string;
  amberSoft: string;
  destructive: string;
  destructiveSoft: string;
  headerGradStart: string;
  headerGradMid: string;
  headerGradEnd: string;
  categories: Record<ExpenseCategoryId, string>;
}

const LIGHT_PALETTE: CardPalette = {
  canvasBg: '#f6f5f0',
  surface1: '#fefefe',
  surface2: '#efeee8',
  surface3: '#e5e3dc',
  border: '#dfddd5',
  text: '#1c2329',
  muted: '#5e6770',
  primary: '#0d9488',
  primarySoft: 'rgba(13, 148, 136, 0.12)',
  primaryBorder: 'rgba(13, 148, 136, 0.28)',
  amber: '#b45309',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  destructive: '#dc2626',
  destructiveSoft: 'rgba(220, 38, 38, 0.12)',
  headerGradStart: 'rgba(13, 148, 136, 0.14)',
  headerGradMid: '#efeee8',
  headerGradEnd: 'rgba(245, 158, 11, 0.16)',
  categories: {
    bait: '#0d9488',
    food: '#d97706',
    drinks: '#2563eb',
    fuel: '#ea580c',
    gear: '#16a34a',
    other: '#64748b',
  },
};

const DARK_PALETTE: CardPalette = {
  canvasBg: '#16191e',
  surface1: '#1e2229',
  surface2: '#262b33',
  surface3: '#313742',
  border: 'rgba(255, 255, 255, 0.1)',
  text: '#f3f2ed',
  muted: '#9ca3af',
  primary: '#2dd4bf',
  primarySoft: 'rgba(45, 212, 191, 0.14)',
  primaryBorder: 'rgba(45, 212, 191, 0.3)',
  amber: '#fbbf24',
  amberSoft: 'rgba(251, 191, 36, 0.15)',
  destructive: '#f87171',
  destructiveSoft: 'rgba(248, 113, 113, 0.16)',
  headerGradStart: 'rgba(45, 212, 191, 0.14)',
  headerGradMid: '#262b33',
  headerGradEnd: 'rgba(251, 191, 36, 0.15)',
  categories: {
    bait: '#2dd4bf',
    food: '#fbbf24',
    drinks: '#60a5fa',
    fuel: '#fb923c',
    gear: '#4ade80',
    other: '#94a3b8',
  },
};

const FONT_FAMILY = "'Manrope Variable', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const CARD_WIDTH = 760;
const OUTER_PAD = 28;
const SECTION_PAD = 22;
const SECTION_GAP = 18;
const INNER_WIDTH = CARD_WIDTH - OUTER_PAD * 2;
const CONTENT_WIDTH = INNER_WIDTH - SECTION_PAD * 2;
const MAX_CANVAS_HEIGHT_PX = 4096;
const DEFAULT_CANVAS_DPR = 2;
const MIN_CANVAS_DPR = 1;

/** Computes an adaptive canvas DPR capped so total backing height stays within mobile GPU limits. */
export function computeCanvasDpr(totalHeight: number): number {
  if (totalHeight <= 0 || totalHeight * DEFAULT_CANVAS_DPR <= MAX_CANVAS_HEIGHT_PX) {
    return DEFAULT_CANVAS_DPR;
  }
  return Math.max(
    MIN_CANVAS_DPR,
    Math.min(DEFAULT_CANVAS_DPR, MAX_CANVAS_HEIGHT_PX / totalHeight),
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1,
): void {
  drawRoundedRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        const lastIdx = lines.length - 1;
        lines[lastIdx] = truncateText(ctx, lines[lastIdx], maxWidth);
        return lines;
      }
      current = word;
    } else {
      lines.push(truncateText(ctx, word, maxWidth));
      if (lines.length === maxLines) {
        return lines;
      }
      current = '';
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

/** Truncates text to fit maxWidth with a trailing ellipsis using binary search. */
export function truncateText(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  if (text.length <= 1) {
    return text ? `${text}…` : '…';
  }
  const ellipsis = '…';
  let low = 1;
  let high = text.length - 1;
  let best = 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (ctx.measureText(`${text.slice(0, mid)}${ellipsis}`).width <= maxWidth) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return `${text.slice(0, best)}${ellipsis}`;
}

function drawAvatarCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  initials: string,
  bgColor: string,
  textColor: string,
  fontSize: number,
): void {
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, cx, cy + 0.5);
}

/** Renders the trip summary card onto an HTMLCanvasElement. */
export function renderTripSummaryCanvas(
  bundle: TripBundle,
  options: { roundToWhole: boolean; theme: 'light' | 'dark' },
): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('Canvas недоступен вне браузера');
  }

  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) {
    throw new Error('2D-контекст Canvas недоступен');
  }

  const palette = options.theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const data = buildTripSummaryCardData(bundle, { roundToWhole: options.roundToWhole });

  measureCtx.font = `800 26px ${FONT_FAMILY}`;
  const totalWidth = measureCtx.measureText(data.totalFormatted).width;
  const totalBlockWidth = Math.max(150, Math.min(230, totalWidth + 16));
  const titleMaxWidth = CONTENT_WIDTH - totalBlockWidth - 24;
  const titleLines = wrapTextLines(measureCtx, data.title, titleMaxWidth, 3);
  const headerHeight = Math.max(122, 74 + titleLines.length * 32 + 26);

  const transferRowHeight = 56;
  const transferRowGap = 10;
  const transfersBodyHeight =
    data.transfers.length === 0
      ? 68
      : data.transfers.length * transferRowHeight +
        (data.transfers.length - 1) * transferRowGap;
  const transfersSectionHeight = 54 + transfersBodyHeight + SECTION_PAD;

  const categoryRowHeight = 42;
  const categoryRowGap = 12;
  const categoriesSectionHeight =
    data.categories.length > 0
      ? 54 +
        data.categories.length * categoryRowHeight +
        (data.categories.length - 1) * categoryRowGap +
        SECTION_PAD
      : 0;

  const balanceRowHeight = 56;
  const balancesBodyHeight =
    data.balances.length === 0
      ? 36
      : data.balances.length * balanceRowHeight;
  const balancesSectionHeight = 54 + balancesBodyHeight + SECTION_PAD;

  const footerHeight = 40;
  const totalHeight =
    OUTER_PAD +
    headerHeight +
    SECTION_GAP +
    transfersSectionHeight +
    (categoriesSectionHeight > 0 ? SECTION_GAP + categoriesSectionHeight : 0) +
    SECTION_GAP +
    balancesSectionHeight +
    SECTION_GAP +
    footerHeight +
    OUTER_PAD;

  const dpr = computeCanvasDpr(totalHeight);
  canvas.width = Math.round(CARD_WIDTH * dpr);
  canvas.height = Math.ceil(totalHeight * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D-контекст Canvas недоступен');
  }

  ctx.scale(dpr, dpr);

  // Canvas background
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, CARD_WIDTH, totalHeight);

  let cursorY = OUTER_PAD;

  // 1. Header Card
  const headerGrad = ctx.createLinearGradient(
    OUTER_PAD,
    cursorY,
    OUTER_PAD + INNER_WIDTH,
    cursorY + headerHeight,
  );
  headerGrad.addColorStop(0, palette.headerGradStart);
  headerGrad.addColorStop(0.55, palette.headerGradMid);
  headerGrad.addColorStop(1, palette.headerGradEnd);

  fillRoundedRect(
    ctx,
    OUTER_PAD,
    cursorY,
    INNER_WIDTH,
    headerHeight,
    20,
    headerGrad,
    palette.border,
  );

  const hx = OUTER_PAD + SECTION_PAD;
  let hy = cursorY + 20;

  // Brand pill
  fillRoundedRect(ctx, hx, hy, 98, 24, 12, palette.primarySoft, palette.primaryBorder);
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Fish&Split', hx + 49, hy + 12.5);

  // Right total spent block
  const rightEdge = OUTER_PAD + INNER_WIDTH - SECTION_PAD;
  ctx.font = `700 11px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('ВСЕГО ПОТРАЧЕНО', rightEdge, hy + 4);

  ctx.font = `800 28px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.text;
  ctx.fillText(data.totalFormatted, rightEdge, hy + 24);

  // Trip title
  hy += 36;
  ctx.font = `800 24px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const line of titleLines) {
    ctx.fillText(line, hx, hy);
    hy += 30;
  }

  // Meta row (date + participants)
  hy += 6;
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.muted;
  ctx.fillText(`${data.formattedDate}  ·  ${data.participantCountLabel}`, hx, hy);

  cursorY += headerHeight + SECTION_GAP;

  // 2. Transfers Card (without payment statuses)
  fillRoundedRect(
    ctx,
    OUTER_PAD,
    cursorY,
    INNER_WIDTH,
    transfersSectionHeight,
    20,
    palette.surface1,
    palette.border,
  );

  ctx.font = `800 16px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('Переводы', OUTER_PAD + SECTION_PAD, cursorY + 18);

  if (data.transfers.length > 0) {
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'right';
    ctx.fillText(`${data.transfers.length}`, rightEdge, cursorY + 20);
  }

  let ty = cursorY + 54;
  if (data.transfers.length === 0) {
    fillRoundedRect(
      ctx,
      OUTER_PAD + SECTION_PAD,
      ty,
      CONTENT_WIDTH,
      68,
      14,
      palette.surface2,
      palette.border,
    );
    ctx.font = `700 14px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Все в расчёте — переводы не требуются', CARD_WIDTH / 2, ty + 34);
  } else {
    for (const transfer of data.transfers) {
      const rx = OUTER_PAD + SECTION_PAD;
      fillRoundedRect(ctx, rx, ty, CONTENT_WIDTH, transferRowHeight, 14, palette.surface2);

      const centerY = ty + transferRowHeight / 2;
      drawAvatarCircle(
        ctx,
        rx + 26,
        centerY,
        14,
        transfer.fromInitials,
        palette.surface3,
        palette.text,
        10,
      );

      ctx.font = `700 13px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('→', rx + 49, centerY);

      drawAvatarCircle(
        ctx,
        rx + 72,
        centerY,
        14,
        transfer.toInitials,
        palette.primarySoft,
        palette.primary,
        10,
      );

      ctx.font = `700 15px ${FONT_FAMILY}`;
      const amountWidth = ctx.measureText(transfer.amountFormatted).width;
      const labelMaxWidth = CONTENT_WIDTH - 98 - amountWidth - 28;
      const labelText = truncateText(
        ctx,
        `${transfer.fromName} → ${transfer.toName}`,
        labelMaxWidth,
      );

      ctx.font = `600 14px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, rx + 98, centerY);

      ctx.font = `800 15px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'right';
      ctx.fillText(transfer.amountFormatted, rx + CONTENT_WIDTH - 16, centerY);

      ty += transferRowHeight + transferRowGap;
    }
  }

  cursorY += transfersSectionHeight;

  // 3. Categories Card
  if (categoriesSectionHeight > 0) {
    cursorY += SECTION_GAP;
    fillRoundedRect(
      ctx,
      OUTER_PAD,
      cursorY,
      INNER_WIDTH,
      categoriesSectionHeight,
      20,
      palette.surface1,
      palette.border,
    );

    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('По категориям', OUTER_PAD + SECTION_PAD, cursorY + 18);

    let cy = cursorY + 54;
    for (const item of data.categories) {
      const cx = OUTER_PAD + SECTION_PAD;
      const barColor = palette.categories[item.category] ?? palette.categories.other;

      // Category dot + label
      ctx.beginPath();
      ctx.arc(cx + 6, cy + 9, 5, 0, Math.PI * 2);
      ctx.fillStyle = barColor;
      ctx.fill();

      ctx.font = `600 14px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, cx + 20, cy + 1);

      ctx.font = `700 14px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'right';
      ctx.fillText(`${item.amountFormatted} · ${item.percentage}%`, cx + CONTENT_WIDTH, cy + 1);

      // Progress track + fill
      const trackY = cy + 26;
      const trackHeight = 8;
      fillRoundedRect(ctx, cx, trackY, CONTENT_WIDTH, trackHeight, 4, palette.surface2);
      const fillWidth = Math.max(
        item.percentage > 0 ? 10 : 0,
        Math.round((CONTENT_WIDTH * Math.min(100, item.percentage)) / 100),
      );
      if (fillWidth > 0) {
        fillRoundedRect(ctx, cx, trackY, fillWidth, trackHeight, 4, barColor);
      }

      cy += categoryRowHeight + categoryRowGap;
    }

    cursorY += categoriesSectionHeight;
  }

  // 4. Balances Card
  cursorY += SECTION_GAP;
  fillRoundedRect(
    ctx,
    OUTER_PAD,
    cursorY,
    INNER_WIDTH,
    balancesSectionHeight,
    20,
    palette.surface1,
    palette.border,
  );

  ctx.font = `800 16px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('Балансы участников', OUTER_PAD + SECTION_PAD, cursorY + 18);

  let by = cursorY + 54;
  if (data.balances.length === 0) {
    ctx.font = `500 13px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.muted;
    ctx.fillText('Нет активных участников', OUTER_PAD + SECTION_PAD, by);
  } else {
    data.balances.forEach((balance, index) => {
      const bx = OUTER_PAD + SECTION_PAD;
      if (index > 0) {
        ctx.fillStyle = palette.border;
        ctx.fillRect(bx, by, CONTENT_WIDTH, 1);
      }

      const centerY = by + balanceRowHeight / 2;
      drawAvatarCircle(
        ctx,
        bx + 18,
        centerY,
        18,
        balance.initials,
        palette.primarySoft,
        palette.primary,
        12,
      );

      ctx.font = `700 13px ${FONT_FAMILY}`;
      const pillTextWidth = ctx.measureText(balance.balanceFormatted).width;
      const pillWidth = Math.max(72, pillTextWidth + 24);
      const pillX = bx + CONTENT_WIDTH - pillWidth;

      let pillBg = palette.surface2;
      let pillText = palette.muted;
      if (balance.sign === 'positive') {
        pillBg = palette.primarySoft;
        pillText = palette.primary;
      } else if (balance.sign === 'negative') {
        pillBg = palette.destructiveSoft;
        pillText = palette.destructive;
      }

      fillRoundedRect(ctx, pillX, centerY - 14, pillWidth, 28, 14, pillBg);
      ctx.font = `800 13px ${FONT_FAMILY}`;
      ctx.fillStyle = pillText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(balance.balanceFormatted, pillX + pillWidth / 2, centerY + 0.5);

      const nameMaxWidth = pillX - (bx + 48) - 14;
      ctx.font = `700 14px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(truncateText(ctx, balance.name, nameMaxWidth), bx + 48, by + 10);

      ctx.font = `500 12px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.muted;
      ctx.fillText(
        truncateText(
          ctx,
          `Потратил: ${balance.paidFormatted} · Доля: ${balance.shareFormatted}`,
          nameMaxWidth,
        ),
        bx + 48,
        by + 30,
      );

      by += balanceRowHeight;
    });
  }

  cursorY += balancesSectionHeight + SECTION_GAP;

  // 5. Footer
  ctx.fillStyle = palette.border;
  ctx.fillRect(OUTER_PAD, cursorY, INNER_WIDTH, 1);
  ctx.font = `600 12px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Fish&Split · Расчёт общих трат', CARD_WIDTH / 2, cursorY + 22);

  return canvas;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+)/.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/** Generates a PNG Blob for the trip summary card. */
export async function renderTripSummaryImageBlob(
  bundle: TripBundle,
  options: { roundToWhole: boolean; theme: 'light' | 'dark' },
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading fails.
    }
  }

  const canvas = renderTripSummaryCanvas(bundle, options);

  return new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
        } catch (error) {
          reject(error instanceof Error ? error : new Error('Не удалось сформировать PNG'));
        }
      }, 'image/png');
      return;
    }

    try {
      resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Не удалось сформировать PNG'));
    }
  });
}
