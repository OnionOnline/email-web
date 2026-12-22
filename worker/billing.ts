import Stripe from 'stripe';

export const MONTHLY_PRICE_CENTS = 1_000;
export const GRACE_SECONDS = 7 * 86_400;
export const RETENTION_SECONDS = 7 * 86_400;

export function stripeClient(secret: string): Stripe {
	if (!secret) throw new Error('Stripe secret key is not configured.');
	return new Stripe(secret, {httpClient: Stripe.createFetchHttpClient()});
}

export async function verifiedStripeEvent(stripe: Stripe, body: string, signature: string | null, secret: string): Promise<Stripe.Event> {
	if (!signature || !secret) throw new Error('Stripe webhook signature is missing.');
	return stripe.webhooks.constructEventAsync(body, signature, secret, 300, Stripe.createSubtleCryptoProvider());
}

export function expectedPrice(price: Stripe.Price): boolean {
	return price.active && price.currency === 'usd' && price.unit_amount === MONTHLY_PRICE_CENTS &&
		price.recurring?.interval === 'month' && price.recurring.interval_count === 1;
}

export function subscriptionPeriodEnd(subscription: Stripe.Subscription): number {
	return Math.max(0, ...subscription.items.data.map((item) => item.current_period_end));
}

export function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
	const subscription = invoice.parent?.subscription_details?.subscription;
	return typeof subscription === 'string' ? subscription : subscription?.id ?? null;
}

export function paidInvoicePeriodEnd(invoice: Stripe.Invoice, priceId: string): number {
	const periods = invoice.lines.data
		.filter((line) => {
			const price = line.pricing?.price_details?.price;
			return (typeof price === 'string' ? price : price?.id) === priceId;
		})
		.map((line) => line.period.end);
	return Math.max(0, ...periods);
}
