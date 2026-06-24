import { useQuery } from '@tanstack/react-query';
import { BedSingle, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { hostelService, StudentHostelInfo } from '@/services/operationsService';
import { useCurrency } from '@/hooks/useCurrency';

/**
 * Hostel details section for the student profile. Renders nothing while
 * loading fails silently for users without hostel access; shows a "Day
 * Scholar" line when the student has no active allocation.
 */
export const StudentHostelSection = ({ studentId }: { studentId: string }) => {
  const { formatCurrency } = useCurrency();
  const infoQ = useQuery({
    queryKey: ['student-hostel', studentId],
    queryFn: () => hostelService.getStudentHostelInfo(studentId),
    enabled: !!studentId,
    retry: false,
  });

  if (infoQ.isError) return null; // e.g. no permission — hide section entirely
  const info: StudentHostelInfo | undefined = infoQ.data?.data;

  return (
    <div>
      <h3 className="font-semibold text-base mb-2 border-b pb-1 flex items-center gap-2">
        <BedSingle className="h-4 w-4" /> Hostel
      </h3>
      {infoQ.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-1">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading hostel details…
        </div>
      ) : !info?.isHosteler ? (
        <p className="text-sm text-muted-foreground">Day scholar — no active hostel allocation.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><span className="text-muted-foreground">Room</span><p className="font-medium">{info.allocation!.roomNumber}{info.allocation!.bedNumber ? ` / Bed ${info.allocation!.bedNumber}` : ''}</p></div>
            <div><span className="text-muted-foreground">Block / Floor</span><p className="font-medium">{[info.allocation!.block, info.allocation!.floor].filter(Boolean).join(' / ') || '—'}</p></div>
            <div><span className="text-muted-foreground">Monthly Fee</span><p className="font-medium">{info.allocation!.monthlyFee ? formatCurrency(info.allocation!.monthlyFee) : '—'}</p></div>
            <div>
              <span className="text-muted-foreground">Fee Status</span>
              <p><Badge variant={info.allocation!.feeStatus === 'paid' ? 'secondary' : 'outline'} className="capitalize mt-0.5">{info.allocation!.feeStatus}</Badge></p>
            </div>
            <div><span className="text-muted-foreground">Allocated Since</span><p className="font-medium">{info.allocation!.allocatedDate ? new Date(info.allocation!.allocatedDate).toLocaleDateString() : '—'}</p></div>
          </div>
          {(info.payments?.length || 0) > 0 && (
            <div>
              <p className="text-muted-foreground text-xs uppercase tracking-wide mb-1">Recent Hostel Fee Payments</p>
              <div className="space-y-1">
                {info.payments!.slice(0, 5).map((p) => (
                  <div key={p.receiptNo} className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-sm">
                    <span className="text-muted-foreground">{p.receiptNo}{p.feeMonth ? ` · ${p.feeMonth}` : ''}</span>
                    <span className="font-medium">{formatCurrency(p.totalAmount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
