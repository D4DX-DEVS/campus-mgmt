import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, DollarSign, Receipt, AlertCircle, CheckCircle2, CreditCard, TicketPercent } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { studentPortalApi } from '@/services/studentPortalService';
import { paymentService, openRazorpayCheckout } from '@/services/paymentService';
import { useCurrency } from '@/hooks/useCurrency';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';

const FREQUENCY_NOTE: Record<string, string> = { yearly: ' · once a year', one_time: ' · one time only' };

const MyFees = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['my-fees'],
    queryFn: () => studentPortalApi.getMyFees(),
  });
  const { formatCurrency } = useCurrency();
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [chosenMonth, setChosenMonth] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPreview, setCouponPreview] = useState<{ couponDiscount: number; totalAmount: number } | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [isCheckingCoupon, setIsCheckingCoupon] = useState(false);

  const { data: configResponse } = useQuery({
    queryKey: ['payment-config'],
    queryFn: () => paymentService.getConfig(),
  });
  const paymentsEnabled = Boolean(configResponse?.data?.enabled);

  // Returning from Stripe Checkout: ?pay_session=cs_... → verify and show the receipt.
  const stripeVerifyDone = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('pay_session');
    const cancelled = params.get('pay_cancelled');
    if (!sessionId && !cancelled) return;
    window.history.replaceState({}, '', window.location.pathname);
    if (cancelled) {
      toast({ title: 'Payment cancelled', description: 'The payment was not completed.', variant: 'destructive' });
      return;
    }
    if (stripeVerifyDone.current) return;
    stripeVerifyDone.current = true;
    (async () => {
      try {
        const verifyResponse = await paymentService.verify({ gatewayOrderId: sessionId! });
        toast({
          title: 'Payment successful',
          description: `Receipt ${verifyResponse.data?.receiptNo || ''} has been generated.`,
        });
        queryClient.invalidateQueries({ queryKey: ['my-fees'] });
      } catch (error: any) {
        toast({
          title: 'Verification failed',
          description: error.response?.data?.message || 'Please contact the office with your payment reference.',
          variant: 'destructive',
        });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fees = data?.data;

  const feeMonths = fees?.feeMonths || [];
  const feeMonth = chosenMonth || (feeMonths.includes(fees?.feeMonth || '') ? fees!.feeMonth : feeMonths[0]) || '';

  // Fees repeat every month: list the ones not yet paid for the chosen month
  const unpaidStructures = useMemo(
    () => (fees?.feeStructures || []).filter((fs: any) => !fs.paidMonths.includes(feeMonth)),
    [fees, feeMonth]
  );

  const selectedStructures = unpaidStructures.filter((fs: any) => selectedIds.includes(fs._id));
  const selectionSubtotal = selectedStructures.reduce((sum: number, fs: any) => sum + (fs.amount || 0), 0);

  const toggleSelection = (id: string) => {
    setCouponPreview(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim() || selectedIds.length === 0) return;
    setIsCheckingCoupon(true);
    try {
      const response = await paymentService.validateCoupon({
        feeStructureIds: selectedIds,
        feeMonth,
        couponCode: couponCode.trim(),
      });
      if (response.data) {
        setCouponPreview({ couponDiscount: response.data.couponDiscount, totalAmount: response.data.totalAmount });
        toast({ title: 'Coupon applied', description: `Discount: ${formatCurrency(response.data.couponDiscount)}` });
      }
    } catch (error: any) {
      setCouponPreview(null);
      toast({
        title: 'Coupon not applied',
        description: error.response?.data?.message || 'This coupon could not be applied.',
        variant: 'destructive',
      });
    } finally {
      setIsCheckingCoupon(false);
    }
  };

  const handlePayOnline = async () => {
    if (selectedIds.length === 0) {
      toast({ title: 'Select fees', description: 'Please select at least one fee to pay.', variant: 'destructive' });
      return;
    }
    setIsPaying(true);
    try {
      const orderResponse = await paymentService.createOrder({
        feeStructureIds: selectedIds,
        feeMonth,
        couponCode: couponPreview ? couponCode.trim() : undefined,
        returnUrl: `${window.location.origin}${window.location.pathname}`,
      });
      const order = orderResponse.data;
      if (!order) throw new Error(orderResponse.message || 'Could not start the payment.');

      if (order.provider === 'stripe') {
        if (!order.checkoutUrl) throw new Error('Could not start the card payment. Please try again.');
        window.location.assign(order.checkoutUrl);
        return; // verification happens after the redirect back
      }

      await openRazorpayCheckout({
        order,
        name: 'Fee Payment',
        description: `${selectedStructures.length} fee item(s)`,
        prefill: { name: user?.name, email: (user as any)?.email },
        onSuccess: async (payload) => {
          try {
            const verifyResponse = await paymentService.verify(payload);
            toast({
              title: 'Payment successful',
              description: `Receipt ${verifyResponse.data?.receiptNo || ''} has been generated.`,
            });
            setSelectedIds([]);
            setCouponCode('');
            setCouponPreview(null);
            queryClient.invalidateQueries({ queryKey: ['my-fees'] });
          } catch (error: any) {
            toast({
              title: 'Verification failed',
              description: error.response?.data?.message || 'Please contact the office with your payment reference.',
              variant: 'destructive',
            });
          } finally {
            setIsPaying(false);
          }
        },
        onDismiss: () => setIsPaying(false),
      });
    } catch (error: any) {
      setIsPaying(false);
      toast({
        title: 'Payment failed to start',
        description: error.response?.data?.message || error.message || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <PageHeader
          title="My Fee Details"
          subtitle={`${fees?.studentName || ''} — ${fees?.className || ''} — Adm No: ${fees?.admissionNo || ''}`}
          icon={Receipt}
        />

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : !fees ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No fee information available.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-8 h-8 text-blue-600" />
                    <div>
                      <p className="text-sm text-muted-foreground">Fees per month</p>
                      <p className="text-xl font-bold">{formatCurrency(fees.summary.totalDue)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-8 h-8 text-green-600" />
                    <div>
                      <p className="text-sm text-muted-foreground">Total Paid</p>
                      <p className="text-xl font-bold text-green-600">{formatCurrency(fees.summary.totalPaid)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4 pb-4">
                  <div className="flex items-center gap-3">
                    {fees.summary.balance > 0 ? (
                      <AlertCircle className="w-8 h-8 text-red-600" />
                    ) : (
                      <CheckCircle2 className="w-8 h-8 text-green-600" />
                    )}
                    <div>
                      <p className="text-sm text-muted-foreground">Due for {fees.feeMonth}</p>
                      <p className={`text-xl font-bold ${fees.summary.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {fees.summary.balance > 0 ? formatCurrency(fees.summary.balance) : 'Paid'}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Pay Online */}
            {paymentsEnabled && feeMonths.length > 0 && fees.feeStructures.length > 0 && (
              <Card className="border-primary/30">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-primary" />
                    Pay Online
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Select
                      value={feeMonth}
                      onValueChange={(month) => {
                        setChosenMonth(month);
                        setSelectedIds([]);
                        setCouponPreview(null);
                      }}
                    >
                      <SelectTrigger className="sm:w-56" aria-label="Fee month">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {feeMonths.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {unpaidStructures.length === 0 && (
                      <p className="text-sm text-muted-foreground">All fees for {feeMonth} are paid.</p>
                    )}
                    {unpaidStructures.map((fs: any) => (
                      <label
                        key={fs._id}
                        className="flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={selectedIds.includes(fs._id)}
                            onCheckedChange={() => toggleSelection(fs._id)}
                          />
                          <div>
                            <p className="text-sm font-medium">{fs.title}</p>
                            <p className="text-xs text-muted-foreground">{fs.feeTypeName}{FREQUENCY_NOTE[fs.frequency] || ''}</p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold">{formatCurrency(fs.amount)}</span>
                      </label>
                    ))}
                  </div>

                  {selectedIds.length > 0 && (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <TicketPercent className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            placeholder="Coupon code (optional)"
                            value={couponCode}
                            onChange={(e) => {
                              setCouponCode(e.target.value.toUpperCase());
                              setCouponPreview(null);
                            }}
                            className="pl-9 uppercase"
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleApplyCoupon}
                          disabled={!couponCode.trim() || isCheckingCoupon}
                        >
                          {isCheckingCoupon && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                          Apply Coupon
                        </Button>
                      </div>

                      <div className="rounded-lg bg-muted/50 p-3 space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Selected fees ({selectedIds.length})</span>
                          <span className="font-medium">{formatCurrency(selectionSubtotal)}</span>
                        </div>
                        {couponPreview && couponPreview.couponDiscount > 0 && (
                          <div className="flex justify-between text-green-600">
                            <span>Coupon discount</span>
                            <span>-{formatCurrency(couponPreview.couponDiscount)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold border-t pt-1 mt-1">
                          <span>Total payable</span>
                          <span>
                            {formatCurrency(couponPreview ? couponPreview.totalAmount : selectionSubtotal)}
                          </span>
                        </div>
                      </div>

                      <Button onClick={handlePayOnline} disabled={isPaying} className="w-full gap-2">
                        {isPaying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                        Pay {formatCurrency(couponPreview ? couponPreview.totalAmount : selectionSubtotal)} Securely
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Fee Structure */}
            {fees.feeStructures.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Fee Structure — {fees.academicYear}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2 font-medium">Fee Type</th>
                          <th className="text-left py-2 font-medium">Title</th>
                          <th className="text-right py-2 font-medium">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fees.feeStructures.map((fs: any) => (
                          <tr key={fs._id} className="border-b last:border-b-0">
                            <td className="py-2">{fs.feeTypeName}</td>
                            <td className="py-2">{fs.title}{FREQUENCY_NOTE[fs.frequency] || ''}</td>
                            <td className="py-2 text-right font-medium">{formatCurrency(fs.amount)}</td>
                          </tr>
                        ))}
                        <tr className="font-bold">
                          <td className="py-2" colSpan={2}>Total per month</td>
                          <td className="py-2 text-right">{formatCurrency(fees.summary.totalDue)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Payment History */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Payment History</CardTitle>
              </CardHeader>
              <CardContent>
                {fees.payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No payments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2 font-medium">Receipt</th>
                          <th className="text-left py-2 font-medium">Date</th>
                          <th className="text-left py-2 font-medium">Method</th>
                          <th className="text-right py-2 font-medium">Amount</th>
                          <th className="text-center py-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fees.payments.map((p: any) => (
                          <tr key={p._id} className="border-b last:border-b-0">
                            <td className="py-2 font-mono text-xs">{p.receiptNo}</td>
                            <td className="py-2">{new Date(p.paymentDate).toLocaleDateString()}</td>
                            <td className="py-2 capitalize">{p.paymentMethod}</td>
                            <td className="py-2 text-right font-medium">{formatCurrency(p.totalAmount)}</td>
                            <td className="py-2 text-center">
                              <Badge variant={p.status === 'paid' ? 'default' : 'secondary'} className="text-xs">
                                {p.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default MyFees;
