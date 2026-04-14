import { useEffect, useMemo, useState } from 'react';
import {
  ensureUserProfile,
  onDailyUsage,
  onUserProfile,
  recordSmartTrainingSession,
  touchUserActivity,
  updateUserProfilePreferences,
} from '../firebase.js';
import {
  buildFreeAccessProfile,
  normalizeAccessProfile,
  resolveAccessCapabilities,
  getTrialDaysRemaining,
} from '../utils/access.js';
import { postApi } from '../services/apiClient.js';

export function useAccessState({ user, preferredLanguage = 'en' }) {
  const [profile, setProfile] = useState(() => buildFreeAccessProfile({ preferredLanguage }));
  const [dailyUsageCount, setDailyUsageCount] = useState(0);
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (!user?.uid) {
      setProfile(buildFreeAccessProfile({ preferredLanguage }));
      setDailyUsageCount(0);
      return undefined;
    }

    let cancelled = false;
    ensureUserProfile({ user, preferredLanguage }).catch((err) => {
      console.warn('ensureUserProfile failed:', err);
    });
    postApi('/api/account/bootstrap', { preferredLanguage }).catch((err) => {
      console.warn('account bootstrap failed:', err);
    });
    touchUserActivity(user.uid).catch(() => {});

    const unsubscribeProfile = onUserProfile(user.uid, (nextProfile) => {
      if (cancelled) return;
      setProfile(normalizeAccessProfile(nextProfile, {
        email: user.email,
        displayName: user.displayName,
        preferredLanguage,
      }));
    });

    const unsubscribeUsage = onDailyUsage(user.uid, (count) => {
      if (!cancelled) setDailyUsageCount(count);
    });

    return () => {
      cancelled = true;
      unsubscribeProfile?.();
      unsubscribeUsage?.();
    };
  }, [preferredLanguage, user]);

  useEffect(() => {
    if (!user?.uid) return;
    updateUserProfilePreferences(user.uid, { preferredLanguage }).catch(() => {});
  }, [preferredLanguage, user?.uid]);

  useEffect(() => {
    setClock(Date.now());
  }, [dailyUsageCount, profile]);

  const derived = useMemo(() => {
    const capabilities = resolveAccessCapabilities({
      profile,
      role: profile?.role ?? null,
      smartTrainingSessionsStarted: dailyUsageCount,
      now: clock,
    });

    return {
      profile,
      capabilities,
      accessLabel: capabilities.accessLabel,
      trialDaysRemaining: getTrialDaysRemaining(profile, clock),
      hasPaidAccess: capabilities.hasPaidAccess,
      hasTeacherAccess: capabilities.hasTeacherAccess,
      freePracticeLocked: capabilities.freePracticeLocked,
      smartTrainingGate: capabilities.smartTrainingGate,
      dailyUsageCount,
    };
  }, [clock, dailyUsageCount, profile]);

  return {
    ...derived,
    async recordSmartTrainingStart() {
      if (!user?.uid) return;
      await recordSmartTrainingSession(user.uid);
    },
    async beginCheckout({ plan, interval }) {
      return postApi('/api/billing/checkout', { plan, interval });
    },
    async openCustomerPortal() {
      return postApi('/api/billing/customer-portal', {});
    },
    async requestMarketingDoubleOptIn({ source = 'settings', legalTextVersion }) {
      return postApi('/api/marketing/preferences', { source, legalTextVersion, preferredLanguage });
    },
    async unsubscribeMarketing({ source = 'settings' } = {}) {
      return postApi('/api/marketing/preferences', { status: 'unsubscribed', source });
    },
    async resubscribeMarketing({ source = 'settings', legalTextVersion }) {
      return postApi('/api/marketing/preferences', { source, legalTextVersion, preferredLanguage });
    },
  };
}
