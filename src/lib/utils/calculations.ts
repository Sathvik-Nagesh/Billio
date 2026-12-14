import type { InvoiceItemForm, InvoiceCalculations, RoundOffMode } from '../../types';
import { amountToWords } from './currency';

export function computeRoundedTotal(
  afterDiscount: number,
  mode: RoundOffMode = 'nearest_1',
  manualRoundOff = 0
): { roundOff: number; grandTotal: number } {
  const safeNet = Number.isFinite(afterDiscount) ? Math.max(0, Number(afterDiscount.toFixed(2))) : 0;

  let grandTotal = safeNet;
  switch (mode) {
    case 'none':
      grandTotal = safeNet;
      break;
    case 'nearest_1':
      grandTotal = Math.round(safeNet);
      break;
    case 'nearest_5':
      grandTotal = Math.round(safeNet / 5) * 5;
      break;
    case 'nearest_10':
      grandTotal = Math.round(safeNet / 10) * 10;
      break;
    case 'floor_10':
      grandTotal = Math.floor(safeNet / 10) * 10;
      break;
    case 'nearest_50':
      grandTotal = Math.round(safeNet / 50) * 50;
      break;
    case 'nearest_100':
      grandTotal = Math.round(safeNet / 100) * 100;
      break;
    case 'manual': {
      const safeManual = Number.isFinite(manualRoundOff) ? manualRoundOff : 0;
      grandTotal = Math.max(0, Number((safeNet + safeManual).toFixed(2)));
      break;
    }
  }

  const roundOff = Number((grandTotal - safeNet).toFixed(2));
  return { roundOff, grandTotal };
}

export function inferRoundOffMode(
  afterDiscount: number,
  savedRoundOff: number
): RoundOffMode {
  const safeRoundOff = Number.isFinite(savedRoundOff) ? Number(savedRoundOff.toFixed(2)) : 0;
  const candidateModes: Exclude<RoundOffMode, 'manual'>[] = [
    'nearest_1',
    'none',
    'nearest_10',
    'floor_10',
    'nearest_5',
    'nearest_50',
    'nearest_100',
  ];

  for (const mode of candidateModes) {
    const { roundOff } = computeRoundedTotal(afterDiscount, mode);
    if (Math.abs(roundOff - safeRoundOff) < 0.01) {
      return mode;
    }
  }
  return 'manual';
}

export function calculateInvoice(
  items: InvoiceItemForm[],
  discountType: 'percentage' | 'flat',
  discountValue: number,
  roundOffMode: RoundOffMode = 'nearest_1',
  manualRoundOff = 0
): InvoiceCalculations {
  const rawSubtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const subtotal = Number(rawSubtotal.toFixed(2));

  const safeDiscount = isNaN(discountValue) || discountValue < 0 ? 0 : discountValue;

  const discountAmount =
    discountType === 'percentage'
      ? Number(((subtotal * Math.min(safeDiscount, 100)) / 100).toFixed(2))
      : Number(Math.min(safeDiscount, subtotal).toFixed(2));

  const afterDiscount = Number((subtotal - discountAmount).toFixed(2));
  const { roundOff, grandTotal } = computeRoundedTotal(afterDiscount, roundOffMode, manualRoundOff);

  return {
    subtotal,
    discountAmount,
    afterDiscount,
    roundOff,
    grandTotal,
    amountInWords: amountToWords(grandTotal),
  };
}

export function calculateLineTotal(quantity: number, unitPrice: number): number {
  return Number((Math.max(0, quantity) * Math.max(0, unitPrice)).toFixed(2));
}
