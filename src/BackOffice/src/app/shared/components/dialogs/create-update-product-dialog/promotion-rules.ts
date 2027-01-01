import {PromotionModel} from '../../../models/product.model';

export const MAX_PROMOTIONS = 10;

/** Saisie brute d'une ligne de promotion. */
export interface PromotionRow {
  quantity: string;
  discountedPrice: string;
}

/** Montant saisi avec une virgule ou un point, deux décimales au plus ; `null` sinon. */
export function parseAmount(value: unknown): number | null {
  const text = String(value ?? '').trim();
  return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : null;
}

export function formatAmount(amount: number): string {
  return (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).replace('.', ',');
}

export function toPromotion(row: PromotionRow): PromotionModel {
  return {quantity: Number(row.quantity), discountedPrice: parseAmount(row.discountedPrice)!};
}

export function samePromotions(left: PromotionModel[], right: PromotionModel[]): boolean {
  const key = (promotions: PromotionModel[]) => promotions
    .map((promotion) => `${promotion.quantity}:${Math.round(promotion.discountedPrice * 100)}`)
    .sort()
    .join('|');
  return key(left) === key(right);
}

/** Une erreur (ou `null`) par ligne, dans l'ordre de saisie. */
export function promotionRowErrors(rows: PromotionRow[], unitPrice: unknown): (string | null)[] {
  const unit = parseAmount(unitPrice);
  const quantities = new Set<number>();

  return rows.map((row) => {
    const quantityText = row.quantity.trim();
    const quantity = /^\d+$/.test(quantityText) ? Number(quantityText) : null;
    const price = parseAmount(row.discountedPrice);

    if (quantity === null || quantity < 2) {
      return 'La quantité doit être un nombre entier d’au moins 2.';
    }
    if (price === null || price <= 0) {
      return 'Le prix du lot doit être supérieur à 0, avec 2 décimales au plus.';
    }
    if (quantities.has(quantity)) {
      return `Il y a déjà une promotion pour ${quantity} articles.`;
    }
    quantities.add(quantity);

    // Comparaison en centimes : 3 × 1,10 ne vaut pas exactement 3,30 en virgule flottante.
    if (unit !== null && Math.round(price * 100) >= quantity * Math.round(unit * 100)) {
      return `Le prix du lot doit être inférieur à ${formatAmount(quantity * Math.round(unit * 100) / 100)} € (${quantity} × le prix unitaire).`;
    }
    return null;
  });
}
