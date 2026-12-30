import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import 'express-async-errors';

import { connectDB } from './config/database';
import { netlifyService } from './services/netlifyService';
import { startLmsScheduler } from './services/lmsScheduler';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { sanitizeRequest } from './middleware/sanitize';

// Import routes
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import branchRoutes from './routes/branches';
import studentRoutes from './routes/students';
import staffRoutes from './routes/staff';
import classRoutes from './routes/classes';
import divisionRoutes from './routes/divisions';
import departmentRoutes from './routes/departments';
import designationRoutes from './routes/designations';
import staffCategoryRoutes from './routes/staffCategories';
import feeRoutes from './routes/fees';
import feeStructureRoutes from './routes/feeStructures';
import feeTypeConfigRoutes from './routes/feeTypeConfigs';
import payrollRoutes from './routes/payroll';
import expenseRoutes from './routes/expenses';
import expenseCategoryRoutes from './routes/expenseCategories';
import incomeCategoryRoutes from './routes/incomeCategories';
import textbookRoutes from './routes/textbooks';
import textbookIndentRoutes from './routes/textbookIndents';
import reportRoutes from './routes/reports';
import activityLogRoutes from './routes/activityLogs';
import transportRouteRoutes from './routes/transportRoutes';
import uploadRoutes from './routes/upload';
import mediaProxyRoutes from './routes/mediaProxy';
import accountingRoutes from './routes/accounting';
import accountRoutes from './routes/accounts';
import incomeRoutes from './routes/income';
import receiptConfigRoutes from './routes/receiptConfigs';
import organizationRoutes from './routes/organizations';
import academicYearRoutes from './routes/academicYears';
import { DomainMapping } from './models/DomainMapping';
import subjectRoutes from './routes/subjects';
import examRoutes from './routes/exams';
import markRoutes from './routes/marks';
import promotionRoutes from './routes/promotions';
import attendanceRoutes from './routes/attendance';
import leaveRequestRoutes from './routes/leaveRequests';
import domainRoutes from './routes/domains';
import helpRoutes from './routes/help';
import orgTemplateRoutes from './routes/orgTemplates';
import timetableConfigRoutes from './routes/timetableConfigs';
import timetableRoutes from './routes/timetables';
import lmsRoutes from './routes/lms';
import studentPortalRoutes from './routes/studentPortal';
import parentPortalRoutes from './routes/parentPortal';
import notificationRoutes from './routes/notifications';
import staffLeaveRoutes from './routes/staffLeaveRequests';
import announcementRoutes from './routes/announcements';
import platformUpdateRoutes from './routes/platformUpdates';
import homeworkRoutes from './routes/homework';
import teacherAllocationRoutes from './routes/teacherAllocations';
import featureRoutes from './routes/features';
import openingBalanceRoutes from './routes/openingBalance';
import publicRoutes from './routes/public';
import websiteRoutes from './routes/website';
import signatoryRoutes from './routes/signatories';
import makerThemeRoutes from './routes/makerThemes';
import makerProjectRoutes from './routes/makerProjects';
import noticeTemplateRoutes from './routes/noticeTemplates';
import admissionRoutes from './routes/admissions';
import calendarRoutes from './routes/calendar';
import hostelRoutes from './routes/hostel';
import healthRoutes from './routes/health';
import inventoryRoutes from './routes/inventory';
import disciplineRoutes from './routes/discipline';
import communicationRoutes from './routes/communication';
import libraryRoutes from './routes/library';
import formRoutes from './routes/forms';
import chatRoutes from './routes/chat';
import paymentRoutes from './routes/payments';
import couponRoutes from './routes/coupons';
import publicPaymentRoutes from './routes/publicPayments';
import roleRoutes from './routes/roles';
import aiRoutes from './routes/ai';
import { seedSystemRoles } from './models/Role';
import { rejectInvalidIds } from './utils/rejectInvalidIds';

const app = express();
const PORT = process.env.PORT || 5001;

// Connect to MongoDB
connectDB();

// Seed/refresh the platform-wide default roles (idempotent)
seedSystemRoles().catch((err) => {
  console.warn('[Roles] Failed to seed system roles:', err?.message || err);
});

// Validate Netlify credentials on startup
netlifyService.validateCredentials().then((result) => {
  if (!result.valid) {
    console.warn(`[Netlify] Configuration warning: ${result.reason}`);
  } else {
    console.log('[Netlify] Credentials validated successfully.');
  }
}).catch(() => { /* non-fatal */ });

// Security middleware
app.use(helmet());

// `npm run dev` sets this. Anything else is treated as production, so a host that forgets
// NODE_ENV still gets the strict origin check and the request limits.
const isDev = process.env.NODE_ENV === 'development';

// Allow main frontend URL + extra origins from env + org custom domains (DomainMapping)
const allowedOriginBase = process.env.FRONTEND_URL || 'http://localhost:3002';
const extraOrigins = new Set(
  (process.env.ADDITIONAL_CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);

// Cache of active custom-domain origins (refreshed every 5 minutes)
let domainOriginCache: Set<string> = new Set();
let domainCacheLoadedAt = 0;
const DOMAIN_CACHE_TTL_MS = 5 * 60 * 1000;
async function refreshDomainOrigins(): Promise<Set<string>> {
  const now = Date.now();
  if (now - domainCacheLoadedAt < DOMAIN_CACHE_TTL_MS) return domainOriginCache;
  try {
    const mappings = await DomainMapping.find({ status: 'active' }).select('domain').lean();
    domainOriginCache = new Set(
      mappings.flatMap((m: any) => [`https://${m.domain}`, `https://www.${m.domain}`])
    );
    domainCacheLoadedAt = now;
  } catch {
    // keep stale cache on failure
  }
  return domainOriginCache;
}

app.use(cors({
  origin: async (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);
    if (origin === allowedOriginBase || extraOrigins.has(origin)) return callback(null, true);
    // Allow any origin in development
    if (isDev) return callback(null, true);
    // In production, allow org custom domains registered via DomainMapping
    const domainOrigins = await refreshDomainOrigins();
    if (domainOrigins.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));

// Rate limiting — higher ceiling in development, configurable via .env in production
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || (isDev ? '5000' : '500')),
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isDev, // disable rate limiting entirely in development
});
app.use('/api/', limiter);

// Stricter limiter for credential endpoints (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '30'),
  message: 'Too many login attempts. Please try again after 15 minutes.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isDev,
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/admin-login', authLimiter);
app.use('/api/auth/parent-login', authLimiter);

// Razorpay webhook needs the RAW body for signature verification — mount before json parser
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// NoSQL-injection sanitization (strips $-operators / dotted keys from input)
app.use(sanitizeRequest);

// Compression middleware
app.use(compression());

// Serve static files (uploaded logos)
app.use('/uploads', express.static('uploads'));

// Logging middleware
if (isDev) {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: isDev ? 'development' : 'production'
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    success: true, 
    message: 'Server is running', 
    timestamp: new Date().toISOString(),
    port: PORT 
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/org-templates', orgTemplateRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/divisions', divisionRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/designations', designationRoutes);
app.use('/api/staff-categories', staffCategoryRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/fee-structures', feeStructureRoutes);
app.use('/api/fee-type-configs', feeTypeConfigRoutes);
app.use('/api/receipt-configs', receiptConfigRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/expense-categories', expenseCategoryRoutes);
app.use('/api/income-categories', incomeCategoryRoutes);
app.use('/api/textbooks', textbookRoutes);
app.use('/api/textbook-indents', textbookIndentRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/transport-routes', transportRouteRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/media', mediaProxyRoutes);
app.use('/api/accounting', accountingRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/income', incomeRoutes);
app.use('/api/academic-years', academicYearRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/marks', markRoutes);
app.use('/api/promotions', promotionRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leave-requests', leaveRequestRoutes);
app.use('/api/domains', domainRoutes);
app.use('/api/help', helpRoutes);
app.use('/api/timetable-configs', timetableConfigRoutes);
app.use('/api/timetables', timetableRoutes);
app.use('/api/lms', lmsRoutes);
app.use('/api/student-portal', studentPortalRoutes);
app.use('/api/parent-portal', parentPortalRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/staff-leave-requests', staffLeaveRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/platform-updates', platformUpdateRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/teacher-allocations', teacherAllocationRoutes);
app.use('/api/features', featureRoutes);
app.use('/api/opening-balance', openingBalanceRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/website', websiteRoutes);
app.use('/api/signatories', signatoryRoutes);
app.use('/api/maker-themes', makerThemeRoutes);
app.use('/api/maker-projects', makerProjectRoutes);
app.use('/api/notice-templates', noticeTemplateRoutes);
app.use('/api/admissions', admissionRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/hostel', hostelRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/discipline', disciplineRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/parent-portal', parentPortalRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/forms', formRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/public/pay', publicPaymentRoutes);
app.use('/api/ai', aiRoutes);

rejectInvalidIds(app); // must stay after the routes above

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  // A developer's machine may be connected to the shared database, so only the deployed server runs this
  if (!isDev) startLmsScheduler();
});

export default app;