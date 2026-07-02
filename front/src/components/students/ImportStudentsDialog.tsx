import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Upload, FileSpreadsheet, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { downloadStudentImportTemplate, parseStudentImportFile, ParsedStudentRow } from '@/utils/studentImportTemplate';
import { useBulkImportStudents } from '@/hooks/useStudents';
import { BulkImportResult } from '@/services/studentService';

interface ImportStudentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: any[];
  branches: any[];
  onSuccess: () => void;
}

const MAX_ROWS = 500;

export const ImportStudentsDialog = ({ open, onOpenChange, classes, branches, onSuccess }: ImportStudentsDialogProps) => {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ParsedStudentRow[]>([]);
  const [parseError, setParseError] = useState('');
  const [result, setResult] = useState<BulkImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const bulkImportMutation = useBulkImportStudents();

  const resetState = () => {
    setFileName('');
    setRows([]);
    setParseError('');
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) resetState();
    onOpenChange(nextOpen);
  };

  const handleDownloadTemplate = () => {
    downloadStudentImportTemplate({
      branches: branches.map((b: any) => b.name).filter(Boolean),
      classes: classes.map((c: any) => ({
        name: c.name,
        branch: branches.find((b: any) => (b.id || b._id) === c.branchId)?.name || ''
      }))
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    setParseError('');
    setFileName(file.name);

    try {
      const parsedRows = await parseStudentImportFile(file);
      if (parsedRows.length === 0) {
        setParseError('No student rows were found in the file. Please use the template and fill in at least one row.');
        setRows([]);
        return;
      }
      if (parsedRows.length > MAX_ROWS) {
        setParseError(`This file has ${parsedRows.length} rows. You can import up to ${MAX_ROWS} students at a time.`);
        setRows([]);
        return;
      }
      setRows(parsedRows);
    } catch (error) {
      setParseError('Could not read this file. Please make sure it is a valid Excel file exported from the template.');
      setRows([]);
    }
  };

  const handleImport = async () => {
    try {
      const response = await bulkImportMutation.mutateAsync(rows);
      if (response.data) {
        setResult(response.data);
        if (response.data.created > 0) {
          toast({
            title: 'Import Complete',
            description: `${response.data.created} of ${response.data.total} student(s) created.`,
          });
          onSuccess();
        }
      }
    } catch {
      // Errors are surfaced via the mutation's onError toast
    }
  };

  const isSubmitting = bulkImportMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Students</DialogTitle>
          <DialogDescription>
            Download the template, fill in student details, then upload it here to create multiple students at once.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Button type="button" variant="outline" onClick={handleDownloadTemplate} className="gap-2">
            <Download className="w-4 h-4" />
            Download Template
          </Button>

          {!result && (
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
                id="student-import-file"
              />
              <label
                htmlFor="student-import-file"
                className="flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-lg p-8 cursor-pointer hover:bg-muted/50 transition-colors"
              >
                <Upload className="w-8 h-8 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {fileName || 'Click to select a filled-in template (.xlsx)'}
                </span>
                <span className="text-xs text-muted-foreground">Up to {MAX_ROWS} students per file</span>
              </label>
              {parseError && <p className="text-sm text-destructive">{parseError}</p>}
            </div>
          )}

          {rows.length > 0 && !result && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4" />
                <p className="text-sm font-medium">{rows.length} student row(s) detected</p>
              </div>
              <div className="border rounded-md max-h-64 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Row</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Division</TableHead>
                      <TableHead>Gender</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.__row}>
                        <TableCell>{row.__row}</TableCell>
                        <TableCell>{row.name || <span className="text-destructive">Missing</span>}</TableCell>
                        <TableCell>{row.class || <span className="text-destructive">Missing</span>}</TableCell>
                        <TableCell>{row.division}</TableCell>
                        <TableCell>{row.gender || <span className="text-destructive">Missing</span>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-3">
              <div className="flex gap-3">
                <Badge variant="outline" className="gap-1 text-green-600 border-green-600">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {result.created} created
                </Badge>
                {result.failed > 0 && (
                  <Badge variant="outline" className="gap-1 text-destructive border-destructive">
                    <XCircle className="w-3.5 h-3.5" /> {result.failed} failed
                  </Badge>
                )}
              </div>
              {result.failed > 0 && (
                <div className="border rounded-md max-h-64 overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Row</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.results.filter(r => !r.success).map((r) => (
                        <TableRow key={r.row}>
                          <TableCell>{r.row}</TableCell>
                          <TableCell>{r.name || '—'}</TableCell>
                          <TableCell className="text-destructive">{r.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          {result ? (
            <Button onClick={() => handleClose(false)}>Close</Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>Cancel</Button>
              <Button
                onClick={handleImport}
                disabled={rows.length === 0 || isSubmitting}
                className="gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Import {rows.length > 0 ? rows.length : ''} Student{rows.length === 1 ? '' : 's'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
