import { Router, Response } from 'express';
import { NotificationRepository } from '../models/notification.repository';
import { AuthenticatedRequest, ApiResponse, authMiddleware, requireRole } from '@ecommerce/shared';

const router = Router();

router.use(authMiddleware);

// Admin-only: View all notification logs
router.get('/logs', requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string, 10) || 50;
    const logs = await NotificationRepository.getLogs(limit);
    return res.status(200).json({
      success: true,
      data: logs,
      correlationId: req.correlationId,
      timestamp: new Date().toISOString(),
    } as ApiResponse);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: { code: 'FETCH_LOGS_ERROR', message: err.message },
      correlationId: req.correlationId,
      timestamp: new Date().toISOString(),
    } as ApiResponse);
  }
});

// View notification history for current user
router.get('/my', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const logs = await NotificationRepository.getByUserId(userId);
    return res.status(200).json({
      success: true,
      data: logs,
      correlationId: req.correlationId,
      timestamp: new Date().toISOString(),
    } as ApiResponse);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: { code: 'FETCH_MY_LOGS_ERROR', message: err.message },
      correlationId: req.correlationId,
      timestamp: new Date().toISOString(),
    } as ApiResponse);
  }
});

export default router;
