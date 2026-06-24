import { proxyPay } from "../proxy";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  return proxyPay("resolve-student", {
    admissionNo: body.admissionNo,
    dateOfBirth: body.dateOfBirth,
  });
}
