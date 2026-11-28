import { type CardId, cardName, sortHand } from '../engine/cards';

// Small French text helpers shared by the strategy modules.

/** "le 7 de Pique", "la Dame de Carreau", "l'As de Cœur", "l'Excuse". */
export function withArticle(c: CardId): string {
  const name = cardName(c);
  if (/^(As|Excuse)/.test(name)) return `l'${name}`;
  return name.startsWith('Dame') ? `la ${name}` : `le ${name}`;
}

/** "a", "a et b", "a, b et c". */
export function frList(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

/** Cards with articles, in hand order: "le Roi de Cœur, la Dame de Cœur et le 7 de Pique". */
export function cardList(cards: readonly CardId[]): string {
  return frList(sortHand(cards).map(withArticle));
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
