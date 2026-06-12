import { apiClient } from '@/lib/api';

export interface PaymentConfig {
  enabled: boolean;
  keyId: string | null;
  provider: string;
}

export interface CreateOrderResult {
  provider: 'razorpay' | 'stripe';
  orderId: string;
  gatewayOrderId: string;
  checkoutUrl?: string;  // Stripe: redirect the browser here
  keyId: string;
  amount: number;        // smallest unit for checkout
  currency: string;
  displayAmount: number; // major units
  subtotal: number;
  couponDiscount: number;
  couponCode?: string;
}

export interface CouponPreview {
  subtotal: number;
  couponDiscount: number;
  totalAmount: number;
  couponCode?: string;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

/** Load the Razorpay checkout script once. */
export function loadRazorpayScript(): Promise<boolean> {
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise((resolve) => {
    if ((window as any).Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
}

export const paymentService = {
  getConfig: async () => {
    const response = await apiClient.get<PaymentConfig>('/payments/config');
    return response.data;
  },
  validateCoupon: async (data: { feeStructureIds: string[]; feeMonth?: string; couponCode: string }) => {
    const response = await apiClient.post<CouponPreview>('/payments/coupon/validate', data);
    return response.data;
  },
  createOrder: async (data: { feeStructureIds: string[]; feeMonth?: string; couponCode?: string; returnUrl?: string }) => {
    const response = await apiClient.post<CreateOrderResult>('/payments/create-order', data);
    return response.data;
  },
  verify: async (data: { gatewayOrderId: string; gatewayPaymentId?: string; gatewaySignature?: string }) => {
    const response = await apiClient.post<{ receiptNo: string; feePaymentId: string; totalAmount: number }>(
      '/payments/verify',
      data
    );
    return response.data;
  },
};

export interface CheckoutOptions {
  order: CreateOrderResult;
  name: string;          // institution name shown on checkout
  description: string;
  prefill?: { name?: string; email?: string; contact?: string };
  onSuccess: (payload: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string }) => void;
  onDismiss?: () => void;
}

/** Open the Razorpay checkout modal for a created order. */
export async function openRazorpayCheckout(options: CheckoutOptions): Promise<void> {
  const loaded = await loadRazorpayScript();
  if (!loaded) throw new Error('Could not load the payment gateway. Please check your connection.');

  const rzp = new (window as any).Razorpay({
    key: options.order.keyId,
    amount: options.order.amount,
    currency: options.order.currency,
    order_id: options.order.gatewayOrderId,
    name: options.name,
    description: options.description,
    prefill: options.prefill,
    theme: { color: '#4f54e8' },
    handler: (response: any) => {
      options.onSuccess({
        gatewayOrderId: response.razorpay_order_id,
        gatewayPaymentId: response.razorpay_payment_id,
        gatewaySignature: response.razorpay_signature,
      });
    },
    modal: {
      ondismiss: () => options.onDismiss?.(),
    },
  });
  rzp.open();
}
