import { proxyPay } from "../proxy";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return proxyPay("verify", {
    gatewayOrderId: body.gatewayOrderId,
    gatewayPaymentId: body.gatewayPaymentId,
    gatewaySignature: body.gatewaySignature,
  });
}
