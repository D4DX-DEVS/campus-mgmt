import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Organization } from '../models/Organization';
import { Student } from '../models/Student';
import { FeePayment } from '../models/FeePayment';
import { FeeStructure } from '../models/FeeStructure';
import { AcademicYear } from '../models/AcademicYear';
import { resolveDomainToOrgId } from '../middleware/publicAuth';
import { resolveGatewayCredentials } from '../services/paymentGateway';
import { buildOrderDraft, createGatewayOrder, verifyAndRecord } from './payments';
import { academicYearMonths, paidMonthsByStructure } from '../utils/feeMonths';
import { isTransportFeeDue } from '../utils/transportFees';

const router = express.Router();

/**
 * PUBLIC fee-payment API for the org website ("Pay Fees" page).
 *
 * Privacy model:
 *  - The student is located ONLY with admission number + date of birth.
 *  - A short-lived signed token (30 min) authorizes the subsequent
 *    create-order call, so a raw studentId can never be supplied by clients.
 *  - Available only when the org enables paymentGateway.publicPaymentsEnabled.
 */

const PUBLIC_PAY_TOKEN_PURPOSE = 'public_pay';

interface PublicPayTokenPayload {
  purpose: string;
  studentId: string;
  organizationId: string;
}

function signStudentToken(studentId: string, organizationId: string): string {
  return jwt.sign(
    { purpose: PUBLIC_PAY_TOKEN_PURPOSE, studentId, organizationId } as PublicPayTokenPayload,
    process.env.JWT_SECRET!,
    { expiresIn: '30m' }
  );
}

function verifyStudentToken(token: string): PublicPayTokenPayload | null {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as PublicPayTokenPayload;
    if (payload.purpose !== PUBLIC_PAY_TOKEN_PURPOSE) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Resolve org from domain or org code; require public payments enabled. */
async function resolvePayableOrg(req: Request): Promise<{ orgId: string } | { error: string; status: number }> {
  const domain = (req.body?.domain || req.query.domain || '') as string;
  const orgCode = (req.body?.orgCode || req.query.orgCode || '') as string;

  let orgId: string | null = null;
  if (domain) orgId = await resolveDomainToOrgId(domain);
  if (!orgId && orgCode) {
    const org = await Organization.findOne({ code: orgCode.toUpperCase().trim(), status: 'active' }).select('_id');
    orgId = org ? String(org._id) : null;
  }
  if (!orgId) return { error: 'Institution could not be identified.', status: 404 };

  const { publicPaymentsEnabled, credentials } = await resolveGatewayCredentials(orgId);
  if (!publicPaymentsEnabled || !credentials) {
    return { error: 'Online payments are not enabled for this institution.', status: 403 };
  }
  return { orgId };
}

// ─── POST /resolve-student — locate student by admission no + DOB ───
router.post('/resolve-student', async (req: Request, res: Response) => {
  try {
    const resolved = await resolvePayableOrg(req);
    if ('error' in resolved) return res.status(resolved.status).json({ success: false, message: resolved.error });

    const admissionNo = String(req.body.admissionNo || '').trim();
    const dateOfBirth = String(req.body.dateOfBirth || '').trim(); // YYYY-MM-DD
    if (!admissionNo || !dateOfBirth) {
      return res.status(400).json({ success: false, message: 'Admission number and date of birth are required.' });
    }

    const student = await Student.findOne({
      organizationId: new Types.ObjectId(resolved.orgId),
      admissionNo,
      status: 'active',
    }).lean();

    // Constant-shape error to avoid leaking which field was wrong
    const notFound = () =>
      res.status(404).json({ success: false, message: 'No matching student was found. Please check the details.' });

    if (!student) return notFound();

    const dob = (student as any).dateOfBirth ? new Date((student as any).dateOfBirth) : null;
    if (!dob) return notFound();
    const dobString = dob.toISOString().slice(0, 10);
    if (dobString !== dateOfBirth) return notFound();

    // Pending fee structures for the current academic year
    const currentAY = await AcademicYear.findOne({
      organizationId: student.organizationId,
      branchId: student.branchId,
      isCurrent: true,
    }).lean();

    let unpaidFees: any[] = [];
    let feeMonths: string[] = [];
    if (currentAY) {
      const [structures, payments] = await Promise.all([
        FeeStructure.find({
          organizationId: student.organizationId,
          branchId: student.branchId,
          academicYear: currentAY.name,
          isActive: true,
          $or: [{ isCommon: true }, { classId: student.classId }],
        }).lean(),
        FeePayment.find({
          studentId: student._id,
          status: { $ne: 'cancelled' },
        }).select('feeItems.feeStructureId feeItems.title feeMonth feeMonths academicYear paymentDate').lean(),
      ]);

      feeMonths = academicYearMonths(currentAY);
      const paidMonths = paidMonthsByStructure(payments, currentAY.name, structures);
      unpaidFees = structures
        .filter((fs: any) => isTransportFeeDue(fs, student))
        .map((fs: any) => ({
          feeStructureId: fs._id,
          title: fs.title,
          feeType: fs.feeTypeName,
          amount: fs.amount,
          frequency: fs.frequency || 'monthly',
          paidMonths: [...(paidMonths.get(String(fs._id)) || [])],
        }))
        .filter((fee) => feeMonths.some((month) => !fee.paidMonths.includes(month)));
    }

    const org = await Organization.findById(resolved.orgId).select('currency currencySymbol name').lean();

    res.json({
      success: true,
      data: {
        studentToken: signStudentToken(String(student._id), resolved.orgId),
        studentName: (student as any).name,
        className: (student as any).class,
        academicYear: currentAY?.name || '',
        unpaidFees,
        feeMonths,
        currency: (org as any)?.currency || 'INR',
        currencySymbol: (org as any)?.currencySymbol || (org as any)?.currency || '',
        institutionName: (org as any)?.name || '',
      },
    });
  } catch (error: any) {
    console.error('Public resolve-student error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// ─── POST /create-order — start a payment for the resolved student ───
router.post('/create-order', async (req: Request, res: Response) => {
  try {
    const tokenPayload = verifyStudentToken(String(req.body.studentToken || ''));
    if (!tokenPayload) {
      return res.status(401).json({ success: false, message: 'Your session has expired. Please look up the student again.' });
    }

    const { publicPaymentsEnabled, credentials } = await resolveGatewayCredentials(tokenPayload.organizationId);
    if (!publicPaymentsEnabled || !credentials) {
      return res.status(403).json({ success: false, message: 'Online payments are not enabled for this institution.' });
    }

    const student = await Student.findOne({
      _id: tokenPayload.studentId,
      organizationId: tokenPayload.organizationId,
      status: 'active',
    }).lean();
    if (!student) return res.status(404).json({ success: false, message: 'Student was not found.' });

    const draft = await buildOrderDraft({
      student,
      feeStructureIds: req.body.feeStructureIds || [],
      feeMonth: req.body.feeMonth,
      couponCode: req.body.couponCode,
    });
    if ('error' in draft) return res.status(400).json({ success: false, message: draft.error });

    const result = await createGatewayOrder({
      student,
      draft,
      source: 'public',
      payer: {
        name: req.body.payerName,
        email: req.body.payerEmail,
        phone: req.body.payerPhone,
      },
      returnUrl: req.body.returnUrl,
    });
    if ('error' in result) return res.status(400).json({ success: false, message: result.error });

    res.status(201).json({ success: true, data: result });
  } catch (error: any) {
    console.error('Public create-order error:', error);
    res.status(500).json({ success: false, message: 'Could not start the payment. Please try again.' });
  }
});

// ─── POST /verify — confirm payment after checkout ───
router.post('/verify', async (req: Request, res: Response) => {
  try {
    const { gatewayOrderId, gatewayPaymentId, gatewaySignature } = req.body;
    if (!gatewayOrderId) {
      return res.status(400).json({ success: false, message: 'Missing payment verification details.' });
    }

    const result = await verifyAndRecord({ gatewayOrderId, gatewayPaymentId, gatewaySignature });
    if ('error' in result) {
      return res.status(result.status).json({ success: false, message: result.error });
    }

    res.json({
      success: true,
      message: 'Payment successful',
      data: {
        receiptNo: (result as any).feePayment?.receiptNo,
        totalAmount: result.order.totalAmount,
        studentName: result.order.studentName,
      },
    });
  } catch (error: any) {
    console.error('Public verify error:', error);
    res.status(500).json({ success: false, message: 'Payment verification failed. Please contact the office.' });
  }
});

export default router;
