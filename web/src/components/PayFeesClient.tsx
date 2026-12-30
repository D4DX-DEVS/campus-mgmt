"use client";

import { useEffect, useRef, useState } from "react";

interface UnpaidFee {
  feeStructureId: string;
  title: string;
  feeType: string;
  amount: number;
  frequency?: "monthly" | "yearly" | "one_time";
  paidMonths: string[];
}

interface StudentInfo {
  studentToken: string;
  studentName: string;
  className: string;
  academicYear: string;
  unpaidFees: UnpaidFee[];
  feeMonths: string[];
  currency: string;
  currencySymbol: string;
  institutionName: string;
}

type Step = "lookup" | "select" | "done";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PayFeesClient() {
  const [step, setStep] = useState<Step>("lookup");
  const [admissionNo, setAdmissionNo] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [student, setStudent] = useState<StudentInfo | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feeMonth, setFeeMonth] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ receiptNo: string; totalAmount: number } | null>(null);

  // Returning from Stripe Checkout: ?pay_session=cs_... → verify and show the receipt.
  const stripeVerifyDone = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("pay_session");
    const cancelled = params.get("pay_cancelled");
    if (!sessionId && !cancelled) return;
    window.history.replaceState({}, "", window.location.pathname);
    if (cancelled) {
      setError("The payment was cancelled before completion.");
      return;
    }
    if (stripeVerifyDone.current) return;
    stripeVerifyDone.current = true;
    setBusy(true);
    (async () => {
      try {
        const verifyRes = await fetch("/api/pay/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gatewayOrderId: sessionId }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData.success) {
          throw new Error(verifyData.message || "Payment verification failed.");
        }
        setReceipt({
          receiptNo: verifyData.data?.receiptNo || "",
          totalAmount: verifyData.data?.totalAmount || 0,
        });
        setStep("done");
      } catch (err: any) {
        setError(err.message || "Payment verification failed.");
      } finally {
        setBusy(false);
      }
    })();
  }, []);

  const fmt = (amount: number) =>
    `${student?.currencySymbol || ""} ${amount.toFixed(2)}`.trim();

  // Fees repeat every month: show the ones not yet paid for the chosen month
  const monthFees = (student?.unpaidFees || []).filter((fee) => !fee.paidMonths.includes(feeMonth));
  const selectedFees = (student?.unpaidFees || []).filter((fee) =>
    selectedIds.includes(fee.feeStructureId)
  );
  const subtotal = selectedFees.reduce((sum, fee) => sum + fee.amount, 0);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/pay/resolve-student", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ admissionNo, dateOfBirth }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Student lookup failed.");
      }
      setStudent(data.data);
      const thisMonth = new Date().toLocaleString("en-US", { month: "long" });
      const months: string[] = data.data.feeMonths || [];
      setFeeMonth(months.includes(thisMonth) ? thisMonth : months[0] || "");
      setSelectedIds([]);
      setStep("select");
    } catch (err: any) {
      setError(err.message || "Student lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  function toggleFee(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handlePay() {
    if (!student || selectedIds.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const orderRes = await fetch("/api/pay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentToken: student.studentToken,
          feeStructureIds: selectedIds,
          feeMonth,
          couponCode: couponCode.trim() || undefined,
          payerEmail: payerEmail.trim() || undefined,
          payerPhone: payerPhone.trim() || undefined,
          returnUrl: `${window.location.origin}${window.location.pathname}`,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        throw new Error(orderData.message || "Could not start the payment.");
      }
      const order = orderData.data;

      if (order.provider === "stripe") {
        if (!order.checkoutUrl) throw new Error("Could not start the card payment.");
        window.location.assign(order.checkoutUrl);
        return; // verification happens after the redirect back
      }

      const loaded = await loadRazorpay();
      if (!loaded) throw new Error("Could not load the payment gateway.");

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.gatewayOrderId,
        name: student.institutionName || "Fee Payment",
        description: `Fees for ${student.studentName}`,
        prefill: {
          name: student.studentName,
          email: payerEmail.trim() || undefined,
          contact: payerPhone.trim() || undefined,
        },
        theme: { color: "#4f54e8" },
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch("/api/pay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                gatewaySignature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.message || "Payment verification failed.");
            }
            setReceipt({
              receiptNo: verifyData.data?.receiptNo || "",
              totalAmount: verifyData.data?.totalAmount || 0,
            });
            setStep("done");
          } catch (err: any) {
            setError(err.message || "Payment verification failed.");
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.open();
    } catch (err: any) {
      setError(err.message || "Could not start the payment.");
      setBusy(false);
    }
  }

  if (step === "done" && receipt) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-black/5 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-3xl">
          ✓
        </div>
        <h2 className="text-2xl font-bold text-ink">Payment Successful</h2>
        <p className="mt-2 text-ink/60">
          Thank you. Your fee payment has been recorded.
        </p>
        <div className="mt-6 rounded-xl bg-black/[0.03] p-4 text-left text-sm">
          <div className="flex justify-between py-1">
            <span className="text-ink/60">Receipt Number</span>
            <span className="font-mono font-semibold">{receipt.receiptNo}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-ink/60">Amount Paid</span>
            <span className="font-semibold">{fmt(receipt.totalAmount)}</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-ink/60">Student</span>
            <span className="font-semibold">{student?.studentName}</span>
          </div>
        </div>
        <p className="mt-4 text-xs text-ink/50">
          A receipt has also been sent to the registered guardian email, if available.
        </p>
        <button
          type="button"
          onClick={() => {
            setStep("lookup");
            setStudent(null);
            setReceipt(null);
            setAdmissionNo("");
            setDateOfBirth("");
            setCouponCode("");
            setSelectedIds([]);
          }}
          className="btn-primary mt-6"
        >
          Make Another Payment
        </button>
      </div>
    );
  }

  if (step === "select" && student) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">{student.studentName}</h2>
              <p className="text-sm text-ink/60">
                {student.className}
                {student.academicYear ? ` • ${student.academicYear}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep("lookup");
                setStudent(null);
                setError("");
              }}
              className="text-sm font-medium text-brand hover:underline"
            >
              Not you? Search again
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
          <h3 className="font-semibold text-ink">Pending Fees</h3>
          {student.unpaidFees.length === 0 ? (
            <p className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-700">
              No pending fees. All fees are paid — thank you!
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              <label htmlFor="feeMonth" className="block text-sm font-medium text-ink/70">
                Fee month
              </label>
              <select
                id="feeMonth"
                value={feeMonth}
                onChange={(e) => {
                  setFeeMonth(e.target.value);
                  setSelectedIds([]);
                }}
                className="input w-full"
              >
                {student.feeMonths.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
              {monthFees.length === 0 && (
                <p className="rounded-xl bg-green-50 p-4 text-sm text-green-700">
                  All fees for {feeMonth} are paid.
                </p>
              )}
              {monthFees.map((fee) => (
                <label
                  key={fee.feeStructureId}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 p-4 transition-colors hover:bg-black/[0.02]"
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(fee.feeStructureId)}
                      onChange={() => toggleFee(fee.feeStructureId)}
                      className="h-4 w-4 accent-brand"
                    />
                    <span>
                      <span className="block text-sm font-medium text-ink">{fee.title}</span>
                      <span className="block text-xs text-ink/50">
                        {fee.feeType}
                        {fee.frequency === "yearly" && " · paid once a year"}
                        {fee.frequency === "one_time" && " · paid once"}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-ink">{fmt(fee.amount)}</span>
                </label>
              ))}
            </div>
          )}

          {selectedIds.length > 0 && (
            <>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Coupon code (optional)"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="input uppercase"
                />
                <input
                  type="email"
                  placeholder="Email for receipt (optional)"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  className="input"
                />
                <input
                  type="tel"
                  placeholder="Phone (optional)"
                  value={payerPhone}
                  onChange={(e) => setPayerPhone(e.target.value)}
                  className="input"
                />
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-black/[0.03] p-4">
                <span className="text-sm text-ink/60">
                  {selectedIds.length} fee item(s) selected
                  {couponCode.trim() ? " • coupon will be applied at checkout" : ""}
                </span>
                <span className="text-lg font-bold text-ink">{fmt(subtotal)}</span>
              </div>

              <button
                type="button"
                onClick={handlePay}
                disabled={busy}
                className="btn-primary mt-4 w-full disabled:opacity-60"
              >
                {busy ? "Processing…" : `Pay ${fmt(subtotal)} Securely`}
              </button>
            </>
          )}

          {error && (
            <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleLookup}
      className="mx-auto max-w-md rounded-2xl border border-black/5 bg-white p-8 shadow-sm"
    >
      <h2 className="text-lg font-bold text-ink">Find Your Fee Details</h2>
      <p className="mt-1 text-sm text-ink/60">
        Enter the student&apos;s admission number and date of birth.
      </p>

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="admissionNo" className="mb-1 block text-sm font-medium text-ink/70">
            Admission Number
          </label>
          <input
            id="admissionNo"
            type="text"
            required
            value={admissionNo}
            onChange={(e) => setAdmissionNo(e.target.value)}
            placeholder="e.g. ADM2024001"
            className="input w-full"
          />
        </div>
        <div>
          <label htmlFor="dateOfBirth" className="mb-1 block text-sm font-medium text-ink/70">
            Date of Birth
          </label>
          <input
            id="dateOfBirth"
            type="date"
            required
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            className="input w-full"
          />
        </div>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={busy} className="btn-primary mt-6 w-full disabled:opacity-60">
        {busy ? "Searching…" : "Continue"}
      </button>

      <p className="mt-4 text-center text-xs text-ink/40">
        Payments are processed securely. Card details never touch our servers.
      </p>
    </form>
  );
}
