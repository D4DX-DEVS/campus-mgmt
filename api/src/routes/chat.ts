import express from 'express';
import Joi from 'joi';
import mongoose from 'mongoose';
import { Conversation } from '../models/Conversation';
import { ChatMessage } from '../models/ChatMessage';
import { User } from '../models/User';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

// Roles that represent school staff (anyone a parent/student is allowed to message).
const STAFF_ROLES = ['platform_admin', 'org_admin', 'branch_admin', 'accountant', 'teacher', 'staff'];

const createConversationSchema = Joi.object({
  userId: Joi.string().optional().allow('').trim(),
  participantIds: Joi.array().items(Joi.string().trim()).optional(),
  title: Joi.string().max(120).optional().allow('').trim(),
  isGroup: Joi.boolean().optional()
});

const sendMessageSchema = Joi.object({
  text: Joi.string().min(1).max(4000).required().trim()
});

function meId(req: AuthenticatedRequest): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(String(req.user!._id));
}

/** Scope helper — restrict chat to the user's organization (branch users add branch). */
function chatScope(req: AuthenticatedRequest): { organizationId?: any; branchId?: any } {
  const scope: any = {};
  if (req.user!.organizationId) scope.organizationId = new mongoose.Types.ObjectId(String(req.user!.organizationId));
  return scope;
}

function isStaffRole(role?: string): boolean {
  return !!role && STAFF_ROLES.includes(role);
}

// GET /api/chat/directory — users I'm allowed to start a conversation with
router.get('/directory', async (req: AuthenticatedRequest, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const scope = chatScope(req);
    if (!scope.organizationId) {
      return res.json({ success: true, message: 'Directory retrieved', data: [] } as ApiResponse);
    }
    const filter: any = {
      ...scope,
      status: 'active',
      _id: { $ne: meId(req) }
    };
    // Branch-level users only see their own branch; org/platform admins see the org.
    if (!['platform_admin', 'org_admin'].includes(req.user!.role) && req.user!.branchId) {
      filter.branchId = new mongoose.Types.ObjectId(String(req.user!.branchId));
    }
    // Parents and students may only message staff.
    if (['parent', 'student'].includes(req.user!.role)) {
      filter.role = { $in: STAFF_ROLES };
    }
    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { email: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }
    const users = await User.find(filter)
      .select('name role email')
      .sort({ name: 1 })
      .limit(30)
      .lean();
    res.json({ success: true, message: 'Directory retrieved', data: users } as ApiResponse);
  } catch (error) {
    console.error('Chat directory error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the directory.' } as ApiResponse);
  }
});

// GET /api/chat/conversations — my conversations with unread counts
router.get('/conversations', async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    const me = meId(req);
    const conversations = await Conversation.find({ ...scope, participantIds: me })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(200)
      .lean();

    // Unread counts in a single aggregation across all my conversations.
    const convIds = conversations.map((c) => c._id);
    const unreadAgg = convIds.length
      ? await ChatMessage.aggregate([
          { $match: { conversationId: { $in: convIds }, senderId: { $ne: me }, readBy: { $ne: me } } },
          { $group: { _id: '$conversationId', count: { $sum: 1 } } }
        ])
      : [];
    const unreadMap: Record<string, number> = {};
    unreadAgg.forEach((u: any) => { unreadMap[String(u._id)] = u.count; });

    const data = conversations.map((c) => {
      const others = (c.participants || []).filter((p: any) => String(p.userId) !== String(me));
      const displayName = c.type === 'group'
        ? (c.title || 'Group')
        : (others[0]?.name || 'Conversation');
      return {
        _id: c._id,
        type: c.type,
        title: displayName,
        participants: c.participants,
        otherRole: c.type === 'direct' ? others[0]?.role : undefined,
        lastMessage: c.lastMessage,
        lastMessageAt: c.lastMessageAt,
        unread: unreadMap[String(c._id)] || 0
      };
    });

    res.json({ success: true, message: 'Conversations retrieved', data } as ApiResponse);
  } catch (error) {
    console.error('Chat conversations error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading conversations.' } as ApiResponse);
  }
});

// GET /api/chat/unread-count — total unread messages (for the nav badge)
router.get('/unread-count', async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    const me = meId(req);
    const convs = await Conversation.find({ ...scope, participantIds: me }).select('_id').lean();
    const ids = convs.map((c) => c._id);
    const count = ids.length
      ? await ChatMessage.countDocuments({ conversationId: { $in: ids }, senderId: { $ne: me }, readBy: { $ne: me } })
      : 0;
    res.json({ success: true, message: 'Unread count retrieved', data: { count } } as ApiResponse);
  } catch (error) {
    console.error('Chat unread-count error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong.' } as ApiResponse);
  }
});

// POST /api/chat/conversations — start/get a direct conversation, or create a group
router.post('/conversations', validate(createConversationSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    if (!scope.organizationId) {
      return res.status(400).json({ success: false, message: 'You are not attached to an organization.' } as ApiResponse);
    }
    const me = meId(req);
    const meRole = req.user!.role;
    const branchId = req.user!.branchId ? new mongoose.Types.ObjectId(String(req.user!.branchId)) : null;

    const isGroup = !!req.body.isGroup && Array.isArray(req.body.participantIds) && req.body.participantIds.length > 0;

    if (isGroup) {
      if (!isStaffRole(meRole)) {
        return res.status(403).json({ success: false, message: 'Only staff can create group conversations.' } as ApiResponse);
      }
      const ids = Array.from(new Set((req.body.participantIds as string[])
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => String(id))));
      const targets = await User.find({ _id: { $in: ids }, ...scope, status: 'active' }).select('name role').lean();
      if (targets.length === 0) {
        return res.status(400).json({ success: false, message: 'No valid participants selected.' } as ApiResponse);
      }
      const participants = [
        { userId: me, name: req.user!.name, role: meRole, lastReadAt: new Date() },
        ...targets.map((t: any) => ({ userId: t._id, name: t.name, role: t.role, lastReadAt: new Date(0) }))
      ];
      const conv = await Conversation.create({
        type: 'group',
        title: (req.body.title || 'Group').trim(),
        participants,
        participantIds: participants.map((p) => p.userId),
        createdBy: me,
        organizationId: scope.organizationId,
        branchId
      });
      return res.status(201).json({ success: true, message: 'Group created', data: conv } as ApiResponse);
    }

    // Direct conversation.
    const otherId = String(req.body.userId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(otherId)) {
      return res.status(400).json({ success: false, message: 'Select a person to message.' } as ApiResponse);
    }
    if (otherId === String(me)) {
      return res.status(400).json({ success: false, message: 'You cannot message yourself.' } as ApiResponse);
    }
    const other = await User.findOne({ _id: otherId, ...scope, status: 'active' }).select('name role branchId').lean();
    if (!other) {
      return res.status(404).json({ success: false, message: 'User not found in your organization.' } as ApiResponse);
    }
    // Parents/students may only message staff.
    if (['parent', 'student'].includes(meRole) && !isStaffRole((other as any).role)) {
      return res.status(403).json({ success: false, message: 'You can only message school staff.' } as ApiResponse);
    }

    const directKey = [String(me), otherId].sort().join(':');
    let conv = await Conversation.findOne({ organizationId: scope.organizationId, directKey });
    if (!conv) {
      conv = await Conversation.create({
        type: 'direct',
        directKey,
        participants: [
          { userId: me, name: req.user!.name, role: meRole, lastReadAt: new Date() },
          { userId: new mongoose.Types.ObjectId(otherId), name: (other as any).name, role: (other as any).role, lastReadAt: new Date(0) }
        ],
        participantIds: [me, new mongoose.Types.ObjectId(otherId)],
        createdBy: me,
        organizationId: scope.organizationId,
        branchId
      });
    }
    res.status(201).json({ success: true, message: 'Conversation ready', data: conv } as ApiResponse);
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while starting the conversation.' } as ApiResponse);
  }
});

// GET /api/chat/conversations/:id/messages — paginated message history (marks read)
router.get('/conversations/:id/messages', async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    const me = meId(req);
    const conv = await Conversation.findOne({ _id: req.params.id, ...scope, participantIds: me });
    if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' } as ApiResponse);

    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10)));
    const before = req.query.before ? new Date(String(req.query.before)) : null;
    const filter: any = { conversationId: conv._id };
    if (before && !isNaN(before.getTime())) filter.createdAt = { $lt: before };

    const messages = await ChatMessage.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    messages.reverse();

    // Mark unread messages as read by me + update my lastReadAt.
    await ChatMessage.updateMany(
      { conversationId: conv._id, senderId: { $ne: me }, readBy: { $ne: me } },
      { $addToSet: { readBy: me } }
    );
    const p = conv.participants.find((pp: any) => String(pp.userId) === String(me));
    if (p) { p.lastReadAt = new Date(); await conv.save(); }

    res.json({
      success: true,
      message: 'Messages retrieved',
      data: messages,
      meta: { conversation: { _id: conv._id, type: conv.type, title: conv.title, participants: conv.participants } }
    } as ApiResponse);
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading messages.' } as ApiResponse);
  }
});

// POST /api/chat/conversations/:id/messages — send a message
router.post('/conversations/:id/messages', validate(sendMessageSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    const me = meId(req);
    const conv = await Conversation.findOne({ _id: req.params.id, ...scope, participantIds: me });
    if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' } as ApiResponse);

    const text = String(req.body.text).trim();
    const msg = await ChatMessage.create({
      conversationId: conv._id,
      senderId: me,
      senderName: req.user!.name,
      senderRole: req.user!.role,
      text,
      readBy: [me],
      organizationId: conv.organizationId,
      branchId: conv.branchId || null
    });

    const now = new Date();
    conv.lastMessage = { text: text.slice(0, 200), senderId: me, senderName: req.user!.name, at: now };
    conv.lastMessageAt = now;
    const p = conv.participants.find((pp: any) => String(pp.userId) === String(me));
    if (p) p.lastReadAt = now;
    await conv.save();

    res.status(201).json({ success: true, message: 'Message sent', data: msg } as ApiResponse);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while sending the message.' } as ApiResponse);
  }
});

// POST /api/chat/conversations/:id/read — mark a conversation as read
router.post('/conversations/:id/read', async (req: AuthenticatedRequest, res) => {
  try {
    const scope = chatScope(req);
    const me = meId(req);
    const conv = await Conversation.findOne({ _id: req.params.id, ...scope, participantIds: me });
    if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' } as ApiResponse);
    await ChatMessage.updateMany(
      { conversationId: conv._id, senderId: { $ne: me }, readBy: { $ne: me } },
      { $addToSet: { readBy: me } }
    );
    const p = conv.participants.find((pp: any) => String(pp.userId) === String(me));
    if (p) { p.lastReadAt = new Date(); await conv.save(); }
    res.json({ success: true, message: 'Marked as read', data: { _id: conv._id } } as ApiResponse);
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong.' } as ApiResponse);
  }
});

export default router;
