import express from 'express';
import { authenticate } from '../middleware/auth';
import { AuthenticatedRequest } from '../types';
import { User } from '../models/User';

const router = express.Router();
router.use(authenticate);

// ─── POST /register-token ─────────────────────────────────────────────────────
router.post('/register-token', async (req: AuthenticatedRequest, res) => {
  try {
    const { token } = req.body as { token?: string };
    if (!token || typeof token !== 'string' || token.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'token is required.',
      });
    }
    await User.findByIdAndUpdate(req.user!._id, {
      $addToSet: { deviceTokens: token.trim() },
    });
    res.json({ success: true, message: 'Token registered.' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /unregister-token ───────────────────────────────────────────────────
router.post('/unregister-token', async (req: AuthenticatedRequest, res) => {
  try {
    const { token } = req.body as { token?: string };
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ success: false, message: 'token is required.' });
    }
    await User.findByIdAndUpdate(req.user!._id, {
      $pull: { deviceTokens: token.trim() },
    });
    res.json({ success: true, message: 'Token unregistered.' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
