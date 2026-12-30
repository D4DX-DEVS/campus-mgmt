import cron from 'node-cron';
import { ClassContentAssignment } from '../models/ClassContentAssignment';

/**
 * LMS Scheduler — runs background jobs for:
 * 1. Activating scheduled assignments when availableFrom arrives
 * 2. Completing assignments past availableUntil
 * 3. Creating recurring assignment instances
 */

// Activate scheduled assignments whose availableFrom has passed
export async function activateScheduledAssignments() {
  try {
    const now = new Date();
    const result = await ClassContentAssignment.updateMany(
      {
        status: 'scheduled',
        availableFrom: { $lte: now }
      },
      {
        $set: { status: 'active', isPublished: true }
      }
    );
    if (result.modifiedCount > 0) {
      console.log(`[LMS Scheduler] Activated ${result.modifiedCount} scheduled assignment(s)`);
    }
  } catch (error) {
    console.error('[LMS Scheduler] Error activating assignments:', error);
  }
}

// Mark expired assignments as completed
export async function completeExpiredAssignments() {
  try {
    const now = new Date();
    const result = await ClassContentAssignment.updateMany(
      {
        status: 'active',
        availableUntil: { $exists: true, $ne: null, $lte: now }
      },
      {
        $set: { status: 'completed' }
      }
    );
    if (result.modifiedCount > 0) {
      console.log(`[LMS Scheduler] Completed ${result.modifiedCount} expired assignment(s)`);
    }
  } catch (error) {
    console.error('[LMS Scheduler] Error completing expired assignments:', error);
  }
}

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Is a new copy due today, given when the last one (or the original) became available? */
export function isRecurrenceDue(assignment: any, now: Date): boolean {
  const { frequency, dayOfWeek, dayOfMonth } = assignment.recurringConfig || {};
  const last = startOfDay(new Date(assignment.lastRecurredAt || assignment.availableFrom));
  const daysSince = Math.round((startOfDay(now).getTime() - last.getTime()) / DAY);
  if (daysSince < 1) return false;

  switch (frequency) {
    case 'daily':
      return true;
    case 'weekly':
      return now.getDay() === (dayOfWeek ?? 1);
    case 'bi_weekly':
      return now.getDay() === (dayOfWeek ?? 1) && (!assignment.lastRecurredAt || daysSince >= 14);
    case 'monthly': {
      // The 31st means the last day in shorter months
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      return now.getDate() === Math.min(dayOfMonth ?? 1, lastDay);
    }
    default:
      return false;
  }
}

// Handle recurring assignments — creates new active instances
export async function processRecurringAssignments(now: Date = new Date()) {
  try {
    // Recurring assignments that have not ended. An original whose own availability has run out is
    // marked completed by the job above, but it keeps recurring; one completed by hand stops.
    const recurring = await ClassContentAssignment.find({
      scheduleType: 'recurring',
      $and: [
        { $or: [{ status: 'active' }, { status: 'completed', availableUntil: { $ne: null, $lte: now } }] },
        { $or: [{ 'recurringConfig.endDate': null }, { 'recurringConfig.endDate': { $gte: startOfDay(now) } }] }
      ]
    }).lean();

    for (const assignment of recurring) {
      if (!isRecurrenceDue(assignment, now)) continue;

      // Claim this run first, so several server instances never create the same copy twice
      const claimed = await ClassContentAssignment.updateOne(
        { _id: assignment._id, lastRecurredAt: assignment.lastRecurredAt ?? null },
        { $set: { lastRecurredAt: now } }
      );
      if (claimed.modifiedCount !== 1) continue;

      await ClassContentAssignment.create({
        contentType: assignment.contentType,
        contentId: assignment.contentId,
        classId: assignment.classId,
        divisionIds: assignment.divisionIds,
        availableFrom: now,
        availableUntil: shiftedDate(now, assignment, assignment.availableUntil),
        dueDate: shiftedDate(now, assignment, assignment.dueDate),
        status: 'active',
        isPublished: true,
        assignedBy: assignment.assignedBy,
        scheduleType: 'immediate', // Child instances are immediate
        title: `${assignment.title} (${now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})`,
        description: assignment.description,
        organizationId: assignment.organizationId,
        branchId: assignment.branchId,
        createdBy: assignment.createdBy
      });
      console.log(`[LMS Scheduler] Created recurring instance for "${assignment.title}"`);
    }
  } catch (error) {
    console.error('[LMS Scheduler] Error processing recurring assignments:', error);
  }
}

/** Give each new instance as long to finish as the original had. */
function shiftedDate(now: Date, assignment: { availableFrom: Date }, date?: Date): Date | undefined {
  if (!date) return undefined;
  const timeAllowed = new Date(date).getTime() - new Date(assignment.availableFrom).getTime();
  return new Date(now.getTime() + Math.max(0, timeAllowed));
}

export function startLmsScheduler() {
  // Run every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    await activateScheduledAssignments();
    await completeExpiredAssignments();
  });

  // Check recurring every hour at minute 0
  cron.schedule('0 * * * *', async () => {
    await processRecurringAssignments();
  });

  console.log('[LMS Scheduler] Started — checking every 5 min (activation/expiry) and hourly (recurring)');

  // Run once on startup
  activateScheduledAssignments();
  completeExpiredAssignments();
  processRecurringAssignments();
}
