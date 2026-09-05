import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import api from '@/lib/api';
import { Download, Loader2, Printer } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { branchesApi } from '@/services/branches';
import { toProxiedUrl } from '@/lib/mediaProxy';

interface TransferCertificateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: any;
  onSuccess: () => void;
}

export const TransferCertificateDialog = ({
  open,
  onOpenChange,
  student,
  onSuccess,
}: TransferCertificateDialogProps) => {
  const [transferType, setTransferType] = useState<'external' | 'internal'>('external');
  const [transferSchoolName, setTransferSchoolName] = useState('');
  const [destinationBranchId, setDestinationBranchId] = useState('');
  const [selectableBranches, setSelectableBranches] = useState<{ _id: string; name: string; code: string }[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [tcData, setTcData] = useState<any>(null);
  const [showPreview, setShowPreview] = useState(false);
  const certificateRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // Load selectable branches when dialog opens
  useEffect(() => {
    if (!open) return;
    setBranchesLoading(true);
    branchesApi.getSelectableBranches()
      .then(res => setSelectableBranches(res.data || []))
      .catch(() => setSelectableBranches([]))
      .finally(() => setBranchesLoading(false));
  }, [open]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setTransferType('external');
      setTransferSchoolName('');
      setDestinationBranchId('');
      setReason('');
      setRemarks('');
      setTransferDate(new Date().toISOString().split('T')[0]);
      setTcData(null);
      setShowPreview(false);
    }
  }, [open]);

  const handleGenerate = async () => {
    if (transferType === 'internal' && !destinationBranchId) {
      toast({ title: 'Error', description: 'Please select a destination branch.', variant: 'destructive' });
      return;
    }

    try {
      setLoading(true);
      const payload: any = {
        transferDate,
        reason,
        remarks,
        transferType,
      };

      if (transferType === 'external') {
        payload.transferSchoolName = transferSchoolName || undefined;
      } else {
        payload.destinationBranchId = destinationBranchId;
      }

      const response = await api.post(`/students/${student._id}/transfer`, payload);

      if (response.data.success) {
        setTcData(response.data.data.transferCertificate);
        setShowPreview(true);
        toast({
          title: 'Success',
          description: response.data.message || 'Transfer certificate generated successfully',
        });
        onSuccess();
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while generating the transfer certificate. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  // html2canvas draws the live DOM into a canvas; any <img> (e.g. the org
  // logo, fetched from a cross-origin storage host via the media proxy) that
  // hasn't finished loading yet is silently skipped rather than erroring, so
  // wait for every image in the certificate to load before capturing it.
  const waitForImages = (root: HTMLElement) => {
    const images = Array.from(root.querySelectorAll('img'));
    return Promise.all(
      images.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      })
    );
  };

  const handleDownloadPDF = async () => {
    if (!certificateRef.current) return;

    try {
      await waitForImages(certificateRef.current);
      const canvas = await html2canvas(certificateRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        allowTaint: true,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`TC_${student.admissionNo}_${new Date().getTime()}.pdf`);

      toast({
        title: 'Downloaded',
        description: 'Transfer certificate downloaded successfully',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Something went wrong while downloading the PDF. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (showPreview && tcData) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Transfer Certificate</DialogTitle>
            <DialogDescription>
              Preview and download the transfer certificate
            </DialogDescription>
          </DialogHeader>

          {/* Certificate Preview */}
          <div ref={certificateRef} className="bg-white p-8 border-2 border-gray-800">
            <div className="text-center mb-6">
              {tcData.organization?.logo && (
                <img
                  src={toProxiedUrl(tcData.organization.logo)}
                  alt={tcData.organization?.name || 'Organization logo'}
                  className="mx-auto mb-3 max-h-20 max-w-[220px] object-contain"
                />
              )}
              {tcData.organization?.name && (
                <h2 className="text-sm font-semibold text-gray-600 mb-1">{tcData.organization.name}</h2>
              )}
              <h1 className="text-2xl font-bold uppercase mb-2">Transfer Certificate</h1>
              <p className="text-sm">{tcData.school?.name || tcData.currentSchool?.name}</p>
              <p className="text-xs text-muted-foreground">{tcData.school?.address || tcData.currentSchool?.address}</p>
              {(tcData.school?.phone || tcData.school?.email) && (
                <p className="text-xs text-muted-foreground">
                  {tcData.school?.phone && `Phone: ${tcData.school.phone}`}
                  {tcData.school?.phone && tcData.school?.email && ' | '}
                  {tcData.school?.email && `Email: ${tcData.school.email}`}
                </p>
              )}
              <div className="border-b-2 border-gray-800 mt-4 mb-4"></div>
            </div>

            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="font-semibold">TC No:</span> {tcData.tcNumber || `${tcData.admissionNo}/TC/${new Date().getFullYear()}`}
                </div>
                <div className="text-right">
                  <span className="font-semibold">Date:</span> {new Date(tcData.generatedDate).toLocaleDateString('en-GB')}
                </div>
              </div>

              <div className="border-t pt-4 space-y-3">
                <div className="grid grid-cols-3">
                  <span className="font-semibold">Student Name:</span>
                  <span className="col-span-2 uppercase">{tcData.studentName}</span>
                </div>

                <div className="grid grid-cols-3">
                  <span className="font-semibold">Admission No:</span>
                  <span className="col-span-2">{tcData.admissionNo}</span>
                </div>

                {tcData.gender && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Gender:</span>
                    <span className="col-span-2 capitalize">{tcData.gender}</span>
                  </div>
                )}

                <div className="grid grid-cols-3">
                  <span className="font-semibold">Class/Division:</span>
                  <span className="col-span-2">{tcData.class}{tcData.section ? ` - ${tcData.section}` : ''}</span>
                </div>

                <div className="grid grid-cols-3">
                  <span className="font-semibold">Date of Birth:</span>
                  <span className="col-span-2">{new Date(tcData.dateOfBirth).toLocaleDateString('en-GB')}</span>
                </div>

                <div className="grid grid-cols-3">
                  <span className="font-semibold">Date of Admission:</span>
                  <span className="col-span-2">{new Date(tcData.dateOfAdmission).toLocaleDateString('en-GB')}</span>
                </div>

                <div className="grid grid-cols-3">
                  <span className="font-semibold">Date of Leaving:</span>
                  <span className="col-span-2">{new Date(tcData.transferDate).toLocaleDateString('en-GB')}</span>
                </div>

                {tcData.fatherName && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Father's Name:</span>
                    <span className="col-span-2">{tcData.fatherName}</span>
                  </div>
                )}

                {tcData.motherName && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Mother's Name:</span>
                    <span className="col-span-2">{tcData.motherName}</span>
                  </div>
                )}

                {tcData.address && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Address:</span>
                    <span className="col-span-2">{tcData.address}</span>
                  </div>
                )}

                {tcData.transferSchoolName && tcData.transferSchoolName !== 'Not Specified' && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Transfer To:</span>
                    <span className="col-span-2">{tcData.transferSchoolName}</span>
                  </div>
                )}

                {tcData.reason && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Reason:</span>
                    <span className="col-span-2">{tcData.reason}</span>
                  </div>
                )}

                {tcData.remarks && (
                  <div className="grid grid-cols-3">
                    <span className="font-semibold">Remarks:</span>
                    <span className="col-span-2">{tcData.remarks}</span>
                  </div>
                )}
              </div>

              <div className="border-t pt-6 mt-8">
                <div className="flex justify-between items-end">
                  <div>
                    <p className="text-xs text-muted-foreground">Issued by: {tcData.generatedBy}</p>
                  </div>
                  <div className="text-center">
                    <div className="border-t border-gray-800 pt-2 w-48">
                      <p className="text-xs font-semibold">Principal/Authorized Signatory</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center text-xs text-muted-foreground mt-4">
                <p>This is a computer-generated certificate</p>
              </div>
            </div>
          </div>

          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => {
              setShowPreview(false);
              setTcData(null);
              onOpenChange(false);
            }}>
              Close
            </Button>
            <Button variant="outline" onClick={handlePrint}>
              <Printer className="w-4 h-4 mr-2" />
              Print
            </Button>
            <Button onClick={handleDownloadPDF}>
              <Download className="w-4 h-4 mr-2" />
              Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Generate Transfer Certificate</DialogTitle>
          <DialogDescription>
            Create a transfer certificate for {student?.firstName} {student?.lastName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Student Info */}
          <div className="rounded-lg bg-muted p-4">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="font-medium">Name:</span> {student?.firstName} {student?.lastName}
              </div>
              <div>
                <span className="font-medium">Admission No:</span> {student?.admissionNo}
              </div>
              <div>
                <span className="font-medium">Class:</span> {student?.class?.name}
              </div>
              <div>
                <span className="font-medium">Division:</span> {student?.division?.name}
              </div>
            </div>
          </div>

          {/* Transfer Type Toggle */}
          <div className="space-y-2">
            <Label>Transfer Destination</Label>
            <div className="flex rounded-md border overflow-hidden">
              <button
                type="button"
                className={`flex-1 px-4 py-2 text-sm font-medium transition-colors ${
                  transferType === 'external'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:bg-muted'
                }`}
                onClick={() => setTransferType('external')}
              >
                Outside School
              </button>
              <button
                type="button"
                className={`flex-1 px-4 py-2 text-sm font-medium transition-colors border-l ${
                  transferType === 'internal'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:bg-muted'
                }`}
                onClick={() => setTransferType('internal')}
              >
                Within Organization
              </button>
            </div>
          </div>

          {/* Conditional destination field */}
          {transferType === 'external' ? (
            <div className="space-y-2">
              <Label htmlFor="transferSchool">Transfer To School (Optional)</Label>
              <Input
                id="transferSchool"
                placeholder="Leave blank if not transferring to specific school"
                value={transferSchoolName}
                onChange={(e) => setTransferSchoolName(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave this blank to generate certificate without destination school
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="destinationBranch">Destination Branch *</Label>
              <select
                id="destinationBranch"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                value={destinationBranchId}
                onChange={(e) => setDestinationBranchId(e.target.value)}
                disabled={branchesLoading}
              >
                <option value="">
                  {branchesLoading ? 'Loading branches...' : 'Select destination branch'}
                </option>
                {selectableBranches
                  .filter(b => b._id !== (student?.branchId?._id || student?.branchId))
                  .map(b => (
                    <option key={b._id} value={b._id}>{b.name} ({b.code})</option>
                  ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Student will be enrolled in the selected branch with the same details and a new admission number.
              </p>
            </div>
          )}

          {/* Transfer Date */}
          <div className="space-y-2">
            <Label htmlFor="transferDate">Date of Leaving *</Label>
            <Input
              id="transferDate"
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
            />
          </div>

          {/* Reason */}
          <div className="space-y-2">
            <Label htmlFor="reason">Reason (Optional)</Label>
            <Input
              id="reason"
              placeholder="e.g., Parent transfer, Relocation"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {/* Remarks */}
          <div className="space-y-2">
            <Label htmlFor="remarks">Remarks (Optional)</Label>
            <Textarea
              id="remarks"
              placeholder="Additional remarks or notes"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleGenerate} disabled={loading}>
            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Generate Certificate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
