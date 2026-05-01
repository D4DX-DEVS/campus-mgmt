import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import api from '@/lib/api';
import { ArrowRight, Loader2 } from 'lucide-react';
import { divisionsApi, Division } from '@/services/divisions';

interface PromoteStudentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedStudents: any[];
  onSuccess: () => void;
  classes: any[];
  branches?: any[];
  divisions?: any[]; // kept for backward compat, not used
}

export const PromoteStudentsDialog = ({
  open,
  onOpenChange,
  selectedStudents,
  onSuccess,
  classes,
  branches = [],
}: PromoteStudentsDialogProps) => {
  // Default target branch to the selected student's own branch (when all same branch)
  const defaultBranchId = (() => {
    const ids = [...new Set(selectedStudents.map(s => s.branchId).filter(Boolean))];
    return ids.length === 1 ? ids[0] : '__any__';
  })();

  const [targetBranchId, setTargetBranchId] = useState(defaultBranchId);
  const [targetClassId, setTargetClassId] = useState('');
  const [targetDivisionId, setTargetDivisionId] = useState('');
  const [classDivisions, setClassDivisions] = useState<Division[]>([]);
  const [divisionsLoading, setDivisionsLoading] = useState(false);
  const [academicYear, setAcademicYear] = useState(new Date().getFullYear().toString());
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Re-sync default branch when selected students change (dialog re-opened)
  useEffect(() => {
    const ids = [...new Set(selectedStudents.map(s => s.branchId).filter(Boolean))];
    setTargetBranchId(ids.length === 1 ? ids[0] : '__any__');
    setTargetClassId('');
    setClassDivisions([]);
    setTargetDivisionId('');
  }, [selectedStudents]);

  // Build unique branches from the branches prop (reliable source)
  const uniqueBranches = branches.filter(b => b._id || b.id).map(b => ({
    id: b._id || b.id,
    name: b.name
  }));

  const getBranchName = (branchId: string) => {
    const b = branches.find((br: any) => (br._id || br.id) === branchId);
    return b ? b.name : '';
  };

  // Fetch divisions when target class changes
  useEffect(() => {
    if (!targetClassId) { setClassDivisions([]); setTargetDivisionId(''); return; }
    setDivisionsLoading(true);
    divisionsApi.getDivisionsByClass(targetClassId)
      .then(res => setClassDivisions(res.data || []))
      .catch(() => setClassDivisions([]))
      .finally(() => setDivisionsLoading(false));
    setTargetDivisionId('');
  }, [targetClassId]);

  // Reset class when branch changes
  useEffect(() => {
    setTargetClassId('');
    setClassDivisions([]);
    setTargetDivisionId('');
  }, [targetBranchId]);

  const filteredClasses = (targetBranchId === '__any__'
    ? classes
    : classes.filter((c: any) => c.branchId === targetBranchId)
  ).filter((c: any, idx: number, arr: any[]) =>
    // Deduplicate by _id
    arr.findIndex(x => x._id === c._id) === idx
  );

  const handlePromote = async () => {
    if (!targetClassId) {
      toast({
        title: 'Error',
        description: 'Please select target class',
        variant: 'destructive',
      });
      return;
    }

    try {
      setLoading(true);
      const studentIds = selectedStudents.map(s => s._id);

      const response = await api.post('/students/promote', {
        studentIds,
        targetClassId,
        targetDivisionId: targetDivisionId || undefined,
        academicYear,
      });

      if (response.data.success) {
        toast({
          title: 'Success',
          description: response.data.message,
        });
        onSuccess();
        onOpenChange(false);
        
        // Reset form
        setTargetBranchId('__any__');
        setTargetClassId('');
        setTargetDivisionId('');
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while promoting students. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const selectedClass = classes.find(c => c._id === targetClassId);
  const selectedDivision = classDivisions.find(d => d._id === targetDivisionId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Promote Students</DialogTitle>
          <DialogDescription>
            Promote {selectedStudents.length} student(s) to a new class and division
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Current Details */}
          <div className="rounded-lg bg-muted p-4">
            <h4 className="text-sm font-medium mb-2">Selected Students:</h4>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {selectedStudents.map((student) => (
                <div key={student._id} className="text-sm text-muted-foreground">
                  {student.admissionNo} - {student.firstName} {student.lastName}
                </div>
              ))}
            </div>
          </div>

          {/* Target Branch (only show if multiple branches exist) */}
          {uniqueBranches.length > 1 && (
            <div className="space-y-2">
              <Label>Target Branch</Label>
              <Select value={targetBranchId} onValueChange={setTargetBranchId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">All Branches</SelectItem>
                  {uniqueBranches.map(b => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Target Class */}
          <div className="space-y-2">
            <Label htmlFor="targetClass">Target Class *</Label>
            <Select value={targetClassId} onValueChange={setTargetClassId}>
              <SelectTrigger>
                <SelectValue placeholder="Select target class" />
              </SelectTrigger>
              <SelectContent>
                {filteredClasses.map((cls: any) => {
                  const branchLabel = uniqueBranches.length > 1 ? ` (${getBranchName(cls.branchId)})` : '';
                  return (
                    <SelectItem key={cls._id} value={cls._id}>
                      {cls.name}{branchLabel}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Target Division */}
          <div className="space-y-2">
            <Label htmlFor="targetDivision">Target Division</Label>
            <Select 
              value={targetDivisionId} 
              onValueChange={setTargetDivisionId}
              disabled={!targetClassId || divisionsLoading}
            >
              <SelectTrigger>
                <SelectValue placeholder={divisionsLoading ? 'Loading...' : 'Select division (optional)'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">-- No division --</SelectItem>
                {classDivisions.map((div) => (
                  <SelectItem key={div._id} value={div._id}>
                    {div.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Academic Year */}
          <div className="space-y-2">
            <Label htmlFor="academicYear">Academic Year</Label>
            <Input
              id="academicYear"
              type="text"
              placeholder="2026"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
            />
          </div>

          {/* Preview */}
          {targetClassId && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-blue-50 text-sm">
              <ArrowRight className="w-4 h-4 text-blue-600" />
              <span>
                Promoting to <strong>{selectedClass?.name}</strong>
                {selectedDivision ? <> - <strong>{selectedDivision.name}</strong></> : ''}
              </span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handlePromote} disabled={loading || !targetClassId}>
            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Promote Students
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
