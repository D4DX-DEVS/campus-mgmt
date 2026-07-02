import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Printer, FileText } from 'lucide-react';
import { staffService } from '@/services/staffService';
import { useToast } from '@/hooks/use-toast';

type LetterType = 'appointment' | 'promotion' | 'experience' | 'termination';

const LETTER_TYPES: { value: LetterType; label: string }[] = [
  { value: 'appointment', label: 'Appointment Letter' },
  { value: 'promotion', label: 'Promotion Letter' },
  { value: 'experience', label: 'Experience Certificate' },
  { value: 'termination', label: 'Termination / Relieving Letter' },
];

interface LetterContext {
  staffName: string;
  employeeId: string;
  designation: string;
  department: string;
  category?: string;
  address?: string;
  dateOfJoining: string;
  salary: number;
  status: string;
  separationType?: string;
  separationReason?: string;
  lastWorkingDate?: string;
  duration?: string;
  previousSalary?: number;
  organizationName: string;
  organizationAddress: string;
  organizationPhone: string;
  organizationEmail: string;
  organizationLogo: string;
  branchName: string;
  branchAddress: string;
  principalName: string;
  issueDate: string;
}

interface Props {
  staffId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
const fmtMoney = (n?: number) =>
  typeof n === 'number' ? `₹${n.toLocaleString('en-IN')}` : '';

export default function StaffLetterGenerator({ staffId, open, onOpenChange }: Props) {
  const { toast } = useToast();
  const printRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [ctx, setCtx] = useState<LetterContext | null>(null);
  const [type, setType] = useState<LetterType>('appointment');

  // Editable overrides
  const [refNo, setRefNo] = useState('');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [extra, setExtra] = useState('');

  useEffect(() => {
    if (!open || !staffId) return;
    let cancelled = false;
    setLoading(true);
    staffService
      .getLetterContext(staffId)
      .then((res) => {
        if (cancelled) return;
        const data: LetterContext = res.data;
        setCtx(data);
        setRefNo(`${data.employeeId}/${new Date().getFullYear()}`);
        setEffectiveDate(new Date().toISOString().slice(0, 10));
        setNewDesignation(data.designation);
        setNewSalary(String(data.salary ?? ''));
      })
      .catch(() => {
        toast({ title: 'Error', description: "Couldn't load letter data. Please try again.", variant: 'destructive' });
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, staffId, toast]);

  const buildBody = (): string => {
    if (!ctx) return '';
    const name = `<strong>${ctx.staffName}</strong>`;
    switch (type) {
      case 'appointment':
        return `
          <p>Dear ${name},</p>
          <p>With reference to your application and the subsequent interview, we are pleased to appoint you to the post of
          <strong>${ctx.designation}</strong> in the <strong>${ctx.department}</strong> department at
          <strong>${ctx.branchName || ctx.organizationName}</strong>, effective from <strong>${fmtDate(effectiveDate)}</strong>.</p>
          <p>Your consolidated monthly remuneration will be <strong>${fmtMoney(Number(newSalary) || ctx.salary)}</strong>,
          subject to the terms, conditions, and service rules of the institution.</p>
          <p>You are expected to discharge your duties diligently and to uphold the values and discipline of the institution.
          We welcome you and look forward to a long and mutually rewarding association.</p>
          ${extra ? `<p>${extra}</p>` : ''}`;
      case 'promotion':
        return `
          <p>Dear ${name},</p>
          <p>In recognition of your dedicated service, performance, and contribution to the institution, we are pleased to
          promote you from <strong>${ctx.designation}</strong> to <strong>${newDesignation}</strong> in the
          <strong>${ctx.department}</strong> department, with effect from <strong>${fmtDate(effectiveDate)}</strong>.</p>
          <p>Consequent to this promotion, your revised monthly remuneration will be
          <strong>${fmtMoney(Number(newSalary) || ctx.salary)}</strong>.</p>
          <p>We congratulate you on this well-deserved advancement and trust that you will continue to discharge your
          enhanced responsibilities with the same commitment and excellence.</p>
          ${extra ? `<p>${extra}</p>` : ''}`;
      case 'experience':
        return `
          <p>This is to certify that ${name} (Employee ID: <strong>${ctx.employeeId}</strong>) was employed with
          <strong>${ctx.branchName || ctx.organizationName}</strong> as <strong>${ctx.designation}</strong> in the
          <strong>${ctx.department}</strong> department.</p>
          <p>During the tenure from <strong>${fmtDate(ctx.dateOfJoining)}</strong> to
          <strong>${fmtDate(ctx.lastWorkingDate)}</strong> (a period of <strong>${ctx.duration}</strong>),
          ${ctx.staffName} discharged the assigned duties and responsibilities with diligence and integrity.</p>
          <p>We found ${ctx.staffName} to be sincere, hardworking, and professional in conduct. We wish them success in all
          future endeavours.</p>
          ${extra ? `<p>${extra}</p>` : ''}`;
      case 'termination':
        return `
          <p>Dear ${name},</p>
          <p>This letter is to formally confirm that your service as <strong>${ctx.designation}</strong> in the
          <strong>${ctx.department}</strong> department at <strong>${ctx.branchName || ctx.organizationName}</strong>
          stands ${ctx.separationType === 'resigned' ? 'relieved further to your resignation' : 'terminated'}, with your
          last working day being <strong>${fmtDate(ctx.lastWorkingDate || effectiveDate)}</strong>.</p>
          ${ctx.separationReason ? `<p>Reason: ${ctx.separationReason}.</p>` : ''}
          <p>You are requested to complete all pending handovers and to return any institutional property in your possession.
          All dues, if any, will be settled as per the institution's policy.</p>
          ${extra ? `<p>${extra}</p>` : ''}`;
    }
  };

  const letterTitle = LETTER_TYPES.find((t) => t.value === type)?.label.toUpperCase() || '';

  const handlePrint = () => {
    if (!printRef.current) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`
      <html><head><title>${letterTitle}</title>
      <style>
        @page { size: A4; margin: 0; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Times New Roman', Georgia, serif; color: #1a1a1a; }
        .pg { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 22mm 24mm; position: relative; }
        .hdr { text-align: center; border-bottom: 2px solid #1a365d; padding-bottom: 8mm; margin-bottom: 8mm; }
        .hdr img { max-height: 70px; margin-bottom: 6px; }
        .org { font-size: 24px; font-weight: bold; color: #1a365d; letter-spacing: 1px; text-transform: uppercase; }
        .br { font-size: 15px; font-weight: 600; color: #2d4a7a; }
        .adr { font-size: 12px; color: #555; }
        .meta { display: flex; justify-content: space-between; font-size: 12px; margin: 6mm 0 8mm; }
        .ttl { text-align: center; font-size: 18px; font-weight: bold; letter-spacing: 2px; text-transform: uppercase; color: #1a365d; text-decoration: underline; margin-bottom: 8mm; }
        .body { font-size: 14.5px; line-height: 2; text-align: justify; }
        .body p { margin-bottom: 5mm; }
        .sign { margin-top: 18mm; display: flex; justify-content: flex-end; text-align: center; }
        .sign .line { border-top: 1px solid #333; width: 170px; margin-bottom: 4px; }
        .sign .nm { font-weight: bold; color: #1a365d; font-size: 13px; }
        .seal { margin-top: 10mm; font-size: 11px; color: #888; font-style: italic; }
        @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      </style></head><body>${printRef.current.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  const isPromotion = type === 'promotion';
  const isAppointment = type === 'appointment';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" /> Generate Letter
          </DialogTitle>
        </DialogHeader>

        {loading || !ctx ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
            {/* Controls */}
            <div className="space-y-4">
              <div>
                <Label>Letter Type</Label>
                <Select value={type} onValueChange={(v) => setType(v as LetterType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LETTER_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Reference No.</Label>
                <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} />
              </div>
              {type !== 'experience' && (
                <div>
                  <Label>{type === 'termination' ? 'Last Working Date' : 'Effective Date'}</Label>
                  <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
                </div>
              )}
              {isPromotion && (
                <div>
                  <Label>New Designation</Label>
                  <Input value={newDesignation} onChange={(e) => setNewDesignation(e.target.value)} />
                </div>
              )}
              {(isPromotion || isAppointment) && (
                <div>
                  <Label>Monthly Salary (₹)</Label>
                  <Input type="number" value={newSalary} onChange={(e) => setNewSalary(e.target.value)} />
                </div>
              )}
              <div>
                <Label>Additional Note (optional)</Label>
                <Textarea rows={3} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Any extra paragraph to include..." />
              </div>
              <Button className="w-full" onClick={handlePrint}>
                <Printer className="h-4 w-4 mr-2" /> Print / Save as PDF
              </Button>
            </div>

            {/* Preview */}
            <div className="border rounded-lg bg-muted/30 p-3 overflow-auto">
              <div ref={printRef}>
                <div className="pg" style={{ background: '#fff', width: '210mm', minHeight: '297mm', margin: '0 auto', padding: '22mm 24mm', fontFamily: "'Times New Roman', Georgia, serif", color: '#1a1a1a' }}>
                  <div className="hdr" style={{ textAlign: 'center', borderBottom: '2px solid #1a365d', paddingBottom: '8mm', marginBottom: '8mm' }}>
                    {ctx.organizationLogo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ctx.organizationLogo} alt="logo" style={{ maxHeight: 70, marginBottom: 6 }} />
                    ) : null}
                    <div className="org" style={{ fontSize: 24, fontWeight: 'bold', color: '#1a365d', letterSpacing: 1, textTransform: 'uppercase' }}>
                      {ctx.organizationName}
                    </div>
                    {ctx.branchName ? <div className="br" style={{ fontSize: 15, fontWeight: 600, color: '#2d4a7a' }}>{ctx.branchName}</div> : null}
                    <div className="adr" style={{ fontSize: 12, color: '#555' }}>{ctx.branchAddress || ctx.organizationAddress}</div>
                    <div className="adr" style={{ fontSize: 12, color: '#555' }}>
                      {[ctx.organizationPhone, ctx.organizationEmail].filter(Boolean).join('  |  ')}
                    </div>
                  </div>
                  <div className="meta" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '6mm 0 8mm' }}>
                    <span>Ref: {refNo}</span>
                    <span>Date: {fmtDate(ctx.issueDate)}</span>
                  </div>
                  <div className="ttl" style={{ textAlign: 'center', fontSize: 18, fontWeight: 'bold', letterSpacing: 2, textTransform: 'uppercase', color: '#1a365d', textDecoration: 'underline', marginBottom: '8mm' }}>
                    {letterTitle}
                  </div>
                  <div className="body" style={{ fontSize: 14.5, lineHeight: 2, textAlign: 'justify' }} dangerouslySetInnerHTML={{ __html: buildBody() }} />
                  <div className="sign" style={{ marginTop: '18mm', display: 'flex', justifyContent: 'flex-end', textAlign: 'center' }}>
                    <div>
                      <div className="line" style={{ borderTop: '1px solid #333', width: 170, marginBottom: 4 }} />
                      <div className="nm" style={{ fontWeight: 'bold', color: '#1a365d', fontSize: 13 }}>
                        {ctx.principalName || 'Principal'}
                      </div>
                      <div style={{ fontSize: 12, color: '#555' }}>{ctx.branchName || ctx.organizationName}</div>
                    </div>
                  </div>
                  <div className="seal" style={{ marginTop: '10mm', fontSize: 11, color: '#888', fontStyle: 'italic' }}>
                    (Official Seal)
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
