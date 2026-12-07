import NativeCloneManager from '../specs/NativeCloneManager';
import type { PlanDefinition, PlanId, Subscription } from '../types';
import { AppError } from '../types';
import { toAppError } from '../utils/errors';

/**
 * Plan catalogue. Quotas are configuration, not code paths: change them here
 * (and, once billing exists, on the server, which is authoritative).
 */
export const PLANS: readonly PlanDefinition[] = [
  {
    id: 'FREE',
    name: 'Free',
    instanceLimit: 2,
    description: 'Try instance management.',
    features: ['Up to 2 instance records', 'Local storage tracking'],
  },
  {
    id: 'BASIC',
    name: 'Basic',
    instanceLimit: 5,
    description: 'For personal use.',
    features: ['Up to 5 instance records', 'Priority updates'],
  },
  {
    id: 'PRO',
    name: 'Pro',
    instanceLimit: 20,
    description: 'For power users.',
    features: ['Up to 20 instance records', 'Priority support'],
  },
  {
    id: 'BUSINESS',
    name: 'Business',
    instanceLimit: null,
    description: 'Quota configured per agreement.',
    features: ['Configurable instance quota', 'Team management (planned)'],
  },
];

export const SubscriptionService = {
  plans: PLANS,

  /**
   * The locally cached plan. `verified` stays false until server-side
   * entitlement checks exist; the UI must not treat it as proof of purchase.
   */
  async getCurrentSubscription(): Promise<Subscription> {
    try {
      const s = await NativeCloneManager.getSubscription();
      return {
        planName: s.planName,
        instanceLimit: s.instanceLimit,
        expiresAt: s.expiresAt ?? undefined,
        userId: s.userId ?? undefined,
        verified: s.verified,
      };
    } catch (error) {
      throw toAppError(error);
    }
  },

  isBillingAvailable(): boolean {
    return false;
  },

  async purchase(_plan: PlanId): Promise<never> {
    throw new AppError(
      'E_NOT_AVAILABLE',
      'Purchases are not available yet. Google Play Billing will be added in a later release.',
    );
  },
};
