import { proxyPay } from "../proxy";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return proxyPay("create-order", {
    studentToken: body.studentToken,
    feeStructureIds: body.feeStructureIds,
    feeMonth: body.feeMonth,
    couponCode: body.couponCode,
    payerName: body.payerName,
    payerEmail: body.payerEmail,
    payerPhone: body.payerPhone,
    returnUrl: body.returnUrl,
  });
}
