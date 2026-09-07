import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageSkeleton } from '@/components/ui/page-skeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { ArrowLeft, Loader2, Users, Target, TrendingUp, Award, Clock, RotateCcw, UserX, FileSpreadsheet, CheckCircle2, AlertTriangle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { submissionApi, assessmentApi, AssessmentSummary, PushToMarkSheetResult } from '@/services/lmsService';

const AssessmentResults = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { confirm, ConfirmationComponent } = useConfirmation();

  const [summary, setSummary] = useState<AssessmentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [pushing, setPushing] = useState(false);
  const [pushResult, setPushResult] = useState<PushToMarkSheetResult | null>(null);
  const [resultOpen, setResultOpen] = useState(false);

  useEffect(() => {
    if (id) loadSummary();
  }, [id]);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await submissionApi.getAssessmentSummary(id!);
      setSummary(res.data);
    } catch (err: any) {
      toast({ title: 'Error', description: err.response?.data?.message || "Couldn't load results. Please try again.", variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handlePushToMarkSheet = () => {
    if (!id) return;
    confirm(
      {
        title: 'Push to Mark Sheet',
        description: 'This transfers graded scores into the linked exam\'s mark sheet, scaled to the subject\'s mark scale. Blank entries are filled in; marks a teacher already entered by hand are left untouched.',
        confirmText: 'Push Scores',
        variant: 'default',
      },
      async () => {
        setPushing(true);
        try {
          const res = await assessmentApi.pushToMarkSheet(id);
          setPushResult(res.data);
          setResultOpen(true);
        } catch (err: any) {
          toast({ title: 'Error', description: err.response?.data?.message || "Couldn't push scores. Please try again.", variant: 'destructive' });
        } finally {
          setPushing(false);
        }
      }
    );
  };

  if (loading) {
    return (
      <AppLayout>
        <PageSkeleton />
      </AppLayout>
    );
  }

  if (!summary) {
    return (
      <AppLayout>
        <div className="text-center py-20 text-muted-foreground">
          <p>No results found</p>
          <Button variant="outline" className="mt-4" onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </AppLayout>
    );
  }

  const { assessment, summary: stats, questionAnalysis, submissions } = summary;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <PageHeader
            title={`${assessment.title} — Results`}
            subtitle={`Total Marks: ${assessment.totalMarks} • Passing: ${assessment.passingMarks}`}
            icon={Award}
            className="flex-1 min-w-[200px]"
          />
          {assessment.linkedExamId && stats.gradedCount > 0 && (
            <Button onClick={handlePushToMarkSheet} disabled={pushing}>
              {pushing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />}
              Push to Mark Sheet
            </Button>
          )}
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.totalSubmissions}{stats.totalStudents > 0 && <span className="text-sm text-muted-foreground font-normal">/{stats.totalStudents}</span>}</p>
                <p className="text-xs text-muted-foreground">Submissions</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <Award className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.passRate.toFixed(0)}%</p>
                <p className="text-xs text-muted-foreground">Pass Rate</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.avgScore.toFixed(1)}</p>
                <p className="text-xs text-muted-foreground">Avg Score</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                <Target className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.highestScore}/{stats.lowestScore}</p>
                <p className="text-xs text-muted-foreground">High / Low</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Secondary Stats: attempt status & time */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                <UserX className="w-5 h-5 text-gray-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.notAttemptedCount}</p>
                <p className="text-xs text-muted-foreground">Not Attempted</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.pendingCount}</p>
                <p className="text-xs text-muted-foreground">Pending Grading</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                <Clock className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.avgTimeSpent > 0 ? `${Math.floor(stats.avgTimeSpent / 60)}m` : '-'}</p>
                <p className="text-xs text-muted-foreground">Avg Time Spent</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center">
                <RotateCcw className="w-5 h-5 text-pink-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.retakenStudentCount}</p>
                <p className="text-xs text-muted-foreground">Students Retook</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Question Analysis */}
        {questionAnalysis.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Question-wise Analysis</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {questionAnalysis.map(qa => (
                <div key={qa.questionNumber} className="flex items-center gap-4">
                  <div className="w-8 text-sm font-medium text-center">Q{qa.questionNumber}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{qa.questionText}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Progress value={qa.accuracy} className="flex-1 h-2" />
                      <span className="text-xs font-medium w-10 text-right">{qa.accuracy.toFixed(0)}%</span>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground whitespace-nowrap">
                    {qa.correct}/{qa.attempted}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Student-wise Results */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Student Results</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Adm No</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>%</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map(sub => (
                <TableRow key={sub._id}>
                  <TableCell className="font-medium">{sub.student.name}</TableCell>
                  <TableCell>{sub.student.admissionNo}</TableCell>
                  <TableCell>{sub.totalMarksAwarded !== undefined ? `${sub.totalMarksAwarded}/${assessment.totalMarks}` : '-'}</TableCell>
                  <TableCell>{sub.percentage !== undefined ? `${sub.percentage}%` : '-'}</TableCell>
                  <TableCell>
                    {sub.isPassed !== undefined && (
                      <Badge className={sub.isPassed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                        {sub.isPassed ? 'Pass' : 'Fail'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{sub.status.replace('_', ' ')}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {submissions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No submissions yet</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Push-to-MarkSheet result */}
      <Dialog open={resultOpen} onOpenChange={setResultOpen}>
        <DialogContent className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              Mark Sheet Updated
            </DialogTitle>
            <DialogDescription>Results of the score transfer to the linked exam's mark sheet.</DialogDescription>
          </DialogHeader>
          {pushResult && (
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between p-2 rounded-lg bg-green-50 dark:bg-green-900/20">
                <span>Transferred</span>
                <Badge className="bg-green-100 text-green-700">{pushResult.transferred}</Badge>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/40">
                <span>Not graded yet (skipped)</span>
                <Badge variant="outline">{pushResult.skippedNotGraded}</Badge>
              </div>
              {pushResult.skippedConflict > 0 && (
                <div className="flex items-center justify-between p-2 rounded-lg bg-orange-50 dark:bg-orange-900/20">
                  <span className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-orange-500" /> Manually-entered marks left untouched</span>
                  <Badge className="bg-orange-100 text-orange-700">{pushResult.skippedConflict}</Badge>
                </div>
              )}
              {pushResult.skippedFinalized > 0 && (
                <div className="flex items-center justify-between p-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                  <span className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-red-500" /> Sheet already finalized</span>
                  <Badge className="bg-red-100 text-red-700">{pushResult.skippedFinalized}</Badge>
                </div>
              )}
              {pushResult.skippedInvalidStudent > 0 && (
                <div className="flex items-center justify-between p-2 rounded-lg bg-muted/40">
                  <span>Student record could not be resolved</span>
                  <Badge variant="outline">{pushResult.skippedInvalidStudent}</Badge>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResultOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmationComponent />
    </AppLayout>
  );
};

export default AssessmentResults;
