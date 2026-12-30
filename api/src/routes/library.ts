import express from 'express';
import Joi from 'joi';
import { Types } from 'mongoose';
import { LibraryBook } from '../models/LibraryBook';
import { BookIssue } from '../models/BookIssue';
import { Student } from '../models/Student';
import { Staff } from '../models/Staff';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

// ─── Books ──────────────────────────────────────────────────────────────────

const bookCreateSchema = Joi.object({
  title: Joi.string().min(1).max(240).required().trim(),
  author: Joi.string().optional().allow('').trim(),
  isbn: Joi.string().optional().allow('').trim(),
  category: Joi.string().optional().allow('').trim(),
  publisher: Joi.string().optional().allow('').trim(),
  edition: Joi.string().optional().allow('').trim(),
  year: Joi.string().optional().allow('').trim(),
  language: Joi.string().optional().allow('').trim(),
  shelf: Joi.string().optional().allow('').trim(),
  totalCopies: Joi.number().integer().min(0).default(1),
  availableCopies: Joi.number().integer().min(0).optional(),
  damagedCopies: Joi.number().integer().min(0).optional(),
  lostCopies: Joi.number().integer().min(0).optional(),
  price: Joi.number().min(0).optional().allow(null),
  coverImageUrl: Joi.string().optional().allow('').trim(),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const bookUpdateSchema = bookCreateSchema.fork(['title'], (s) => s.optional());

// GET /api/library/books
router.get('/books', checkPermission('library', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.category) filter.category = req.query.category;
    if (req.query.available === 'true') filter.availableCopies = { $gt: 0 };
    if (req.query.search) {
      filter.$or = [
        { title: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { author: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { isbn: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { category: { $regex: escapeRegex(req.query.search), $options: 'i' } }
      ];
    }
    const books = await LibraryBook.find(filter).sort({ title: 1 }).lean();
    res.json({ success: true, message: 'Books retrieved successfully', data: books } as ApiResponse);
  } catch (error) {
    console.error('Get books error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading books.' } as ApiResponse);
  }
});

// POST /api/library/books
router.post('/books', checkPermission('library', 'create'), validate(bookCreateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);
    const total = req.body.totalCopies ?? 1;
    const available = req.body.availableCopies ?? total;
    const book = await LibraryBook.create({
      ...req.body,
      totalCopies: total,
      availableCopies: Math.min(available, total),
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    res.status(201).json({ success: true, message: 'Book added successfully', data: book } as ApiResponse);
  } catch (error) {
    console.error('Create book error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while adding the book.' } as ApiResponse);
  }
});

// PUT /api/library/books/:id
router.put('/books/:id', checkPermission('library', 'update'), validate(bookUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const book = await LibraryBook.findOne(filter);
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' } as ApiResponse);

    const issuedCount = await BookIssue.countDocuments({ bookId: book._id, status: 'issued' });
    const fields = req.body;
    if (fields.title !== undefined) book.title = fields.title;
    if (fields.author !== undefined) book.author = fields.author;
    if (fields.isbn !== undefined) book.isbn = fields.isbn;
    if (fields.category !== undefined) book.category = fields.category;
    if (fields.publisher !== undefined) book.publisher = fields.publisher;
    if (fields.edition !== undefined) book.edition = fields.edition;
    if (fields.year !== undefined) book.year = fields.year;
    if (fields.language !== undefined) book.language = fields.language;
    if (fields.shelf !== undefined) book.shelf = fields.shelf;
    if (fields.price !== undefined) book.price = fields.price;
    if (fields.coverImageUrl !== undefined) book.coverImageUrl = fields.coverImageUrl;
    if (fields.notes !== undefined) book.notes = fields.notes;
    if (fields.damagedCopies !== undefined) book.damagedCopies = fields.damagedCopies;
    if (fields.lostCopies !== undefined) book.lostCopies = fields.lostCopies;
    if (fields.totalCopies !== undefined) book.totalCopies = fields.totalCopies;
    // Always worked out from the other counts: the edit form sends back the old availableCopies
    book.availableCopies = Math.max(0, book.totalCopies - issuedCount - (book.damagedCopies || 0) - (book.lostCopies || 0));
    await book.save();
    res.json({ success: true, message: 'Book updated successfully', data: book } as ApiResponse);
  } catch (error) {
    console.error('Update book error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the book.' } as ApiResponse);
  }
});

// DELETE /api/library/books/:id
router.delete('/books/:id', checkPermission('library', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const issued = await BookIssue.countDocuments({ bookId: req.params.id, status: 'issued' });
    if (issued > 0) return res.status(400).json({ success: false, message: 'Cannot delete a book that is currently issued.' } as ApiResponse);
    const book = await LibraryBook.findOneAndDelete(filter);
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' } as ApiResponse);
    res.json({ success: true, message: 'Book deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete book error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the book.' } as ApiResponse);
  }
});

// GET /api/library/books/:id/history — full borrow history for one book
router.get('/books/:id/history', checkPermission('library', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { bookId: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const history = await BookIssue.find(filter).sort({ issueDate: -1 }).lean();
    res.json({ success: true, message: 'Book history retrieved successfully', data: history } as ApiResponse);
  } catch (error) {
    console.error('Get book history error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the history.' } as ApiResponse);
  }
});

// ─── Issues ─────────────────────────────────────────────────────────────────

const issueCreateSchema = Joi.object({
  bookId: Joi.string().required(),
  borrowerType: Joi.string().valid('student', 'staff').required(),
  borrowerId: Joi.string().required(),
  issueDate: Joi.date().optional(),
  dueDate: Joi.date().required(),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const returnSchema = Joi.object({
  returnDate: Joi.date().optional(),
  returnCondition: Joi.string().valid('good', 'damaged', 'lost').default('good'),
  fine: Joi.number().min(0).optional().allow(null),
  notes: Joi.string().optional().allow('').trim()
});

// GET /api/library/issues
router.get('/issues', checkPermission('library', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.status) filter.status = req.query.status;
    if (req.query.borrowerType) filter.borrowerType = req.query.borrowerType;
    if (req.query.bookId) filter.bookId = req.query.bookId;
    if (req.query.borrowerId) filter.borrowerId = req.query.borrowerId;
    if (req.query.classId) filter.classId = req.query.classId;
    if (req.query.className) filter.className = req.query.className;
    if (req.query.returnCondition) filter.returnCondition = req.query.returnCondition;
    if (req.query.overdue === 'true') {
      filter.status = 'issued';
      filter.dueDate = { $lt: new Date() };
    }
    if (req.query.search) {
      filter.$or = [
        { bookTitle: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { borrowerName: { $regex: escapeRegex(req.query.search), $options: 'i' } }
      ];
    }
    const issues = await BookIssue.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, message: 'Issues retrieved successfully', data: issues } as ApiResponse);
  } catch (error) {
    console.error('Get issues error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading issues.' } as ApiResponse);
  }
});

// POST /api/library/issues — issue a book to a student or staff
router.post('/issues', checkPermission('library', 'create'), validate(issueCreateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);

    const bookFilter: any = { _id: req.body.bookId };
    Object.assign(bookFilter, getOrgBranchFilter(req));
    const book = await LibraryBook.findOne(bookFilter);
    if (!book) return res.status(404).json({ success: false, message: 'Book not found.' } as ApiResponse);
    if (book.availableCopies <= 0) return res.status(400).json({ success: false, message: 'No copies of this book are available.' } as ApiResponse);

    // Resolve borrower
    let borrowerName = '';
    let classId: any = null;
    let className: string | undefined;
    let section: string | undefined;
    if (req.body.borrowerType === 'student') {
      const sFilter: any = { _id: req.body.borrowerId };
      Object.assign(sFilter, getOrgBranchFilter(req));
      const student = await Student.findOne(sFilter).select('name class classId section');
      if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);
      borrowerName = student.name;
      classId = (student as any).classId || null;
      className = (student as any).class;
      section = (student as any).section;
    } else {
      const stFilter: any = { _id: req.body.borrowerId };
      Object.assign(stFilter, getOrgBranchFilter(req));
      const staff = await Staff.findOne(stFilter).select('name');
      if (!staff) return res.status(404).json({ success: false, message: 'Staff member not found.' } as ApiResponse);
      borrowerName = (staff as any).name;
    }

    const issue = await BookIssue.create({
      bookId: book._id,
      bookTitle: book.title,
      bookAuthor: book.author,
      isbn: book.isbn,
      borrowerType: req.body.borrowerType,
      borrowerId: new Types.ObjectId(req.body.borrowerId),
      borrowerName,
      classId,
      className,
      section,
      issueDate: req.body.issueDate || new Date(),
      dueDate: req.body.dueDate,
      status: 'issued',
      issuedBy: req.user?.name,
      notes: req.body.notes,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });

    book.availableCopies = Math.max(0, book.availableCopies - 1);
    await book.save();

    res.status(201).json({ success: true, message: 'Book issued successfully', data: issue } as ApiResponse);
  } catch (error) {
    console.error('Issue book error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while issuing the book.' } as ApiResponse);
  }
});

// PUT /api/library/issues/:id/return — return a book (good / damaged / lost)
router.put('/issues/:id/return', checkPermission('library', 'update'), validate(returnSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const issue = await BookIssue.findOne(filter);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue record not found.' } as ApiResponse);
    if (issue.status !== 'issued') return res.status(400).json({ success: false, message: 'This book has already been returned.' } as ApiResponse);

    const condition: 'good' | 'damaged' | 'lost' = req.body.returnCondition || 'good';
    issue.returnDate = req.body.returnDate || new Date();
    issue.returnCondition = condition;
    issue.status = condition === 'lost' ? 'lost' : 'returned';
    if (req.body.fine !== undefined && req.body.fine !== null) issue.fine = req.body.fine;
    if (req.body.notes !== undefined) issue.notes = req.body.notes;
    issue.receivedBy = req.user?.name;
    await issue.save();

    // Reconcile stock on the book
    const book = await LibraryBook.findById(issue.bookId);
    if (book) {
      if (condition === 'good') {
        book.availableCopies = Math.min(book.totalCopies, book.availableCopies + 1);
      } else if (condition === 'damaged') {
        // Copy comes back but is unusable — count as damaged, total unchanged.
        book.damagedCopies = (book.damagedCopies || 0) + 1;
      } else if (condition === 'lost') {
        // Copy never comes back — remove it from the total stock.
        book.lostCopies = (book.lostCopies || 0) + 1;
        book.totalCopies = Math.max(0, book.totalCopies - 1);
      }
      await book.save();
    }

    res.json({ success: true, message: 'Book returned successfully', data: issue } as ApiResponse);
  } catch (error) {
    console.error('Return book error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while returning the book.' } as ApiResponse);
  }
});

// DELETE /api/library/issues/:id
router.delete('/issues/:id', checkPermission('library', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const issue = await BookIssue.findOneAndDelete(filter);
    if (!issue) return res.status(404).json({ success: false, message: 'Issue record not found.' } as ApiResponse);
    // If it was still on loan, restore the available copy.
    if (issue.status === 'issued') {
      const book = await LibraryBook.findById(issue.bookId);
      if (book) { book.availableCopies = Math.min(book.totalCopies, book.availableCopies + 1); await book.save(); }
    }
    res.json({ success: true, message: 'Issue record deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete issue error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the record.' } as ApiResponse);
  }
});

// GET /api/library/stats — dashboard summary
router.get('/stats', checkPermission('library', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const scope: any = {};
    Object.assign(scope, getOrgBranchFilter(req));
    const [titles, issuedNow, overdue, damaged, lost, copiesAgg] = await Promise.all([
      LibraryBook.countDocuments(scope),
      BookIssue.countDocuments({ ...scope, status: 'issued' }),
      BookIssue.countDocuments({ ...scope, status: 'issued', dueDate: { $lt: new Date() } }),
      BookIssue.countDocuments({ ...scope, returnCondition: 'damaged' }),
      BookIssue.countDocuments({ ...scope, status: 'lost' }),
      LibraryBook.aggregate([
        { $match: scope },
        { $group: { _id: null, total: { $sum: '$totalCopies' }, available: { $sum: '$availableCopies' } } }
      ])
    ]);
    const copies = copiesAgg[0] || { total: 0, available: 0 };
    res.json({
      success: true,
      message: 'Stats retrieved successfully',
      data: {
        titles,
        totalCopies: copies.total,
        availableCopies: copies.available,
        issuedNow,
        overdue,
        damaged,
        lost
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Library stats error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading stats.' } as ApiResponse);
  }
});

export default router;
