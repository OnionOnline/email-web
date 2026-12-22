export const PRICE_PER_PERIOD_CENTS = 1_000;

export function oneTimePriceCents(periods) {
	if (!Number.isInteger(periods) || periods < 1 || periods > 24) throw new RangeError('Choose between 1 and 24 periods.');
	return periods === 12 ? 10_000 : periods === 24 ? 19_000 : periods * PRICE_PER_PERIOD_CENTS;
}
