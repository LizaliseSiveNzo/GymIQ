// Compare the signed event with the checkout created by our server.
export function matchesCheckout(payment: {status?: unknown; amount?: unknown; currency?: unknown; mode?: unknown; id?: unknown}, checkout: {amount: number; currency: string; mode: string} | null) {
  return !!checkout && payment.status === 'succeeded' && typeof payment.id === 'string' && payment.id.length > 0
    && Number.isSafeInteger(payment.amount) && payment.amount === checkout.amount
    && payment.currency === 'ZAR' && payment.currency === checkout.currency && payment.mode === checkout.mode;
}
