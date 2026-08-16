import { Router } from 'express';
import { UserController, updateProfileSchema, addAddressSchema } from '../controllers/user.controller';
import { authMiddleware, validateBody } from '@ecommerce/shared';

const router = Router();

// Protected profile & address routes
router.use(authMiddleware);

router.get('/profile', UserController.getProfile);
router.put('/profile', validateBody(updateProfileSchema), UserController.updateProfile);

router.get('/addresses', UserController.getAddresses);
router.post('/addresses', validateBody(addAddressSchema), UserController.addAddress);
router.delete('/addresses/:id', UserController.deleteAddress);

export default router;
