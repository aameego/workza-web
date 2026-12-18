import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { updateStoredUser } from "../lib/authStorage";
import {
  changeMyPassword,
  createCorrection,
  decideCorrection,
  getCorrectionsForReview,
  type CorrectionStatus,
  disableTwoFactor,
  enableTwoFactor,
  getMyCorrections,
  getMyProfile,
  getNotificationPrefs,
  updateMyProfile,
  updateNotificationPref,
  uploadProfilePhoto,
  type MyProfile,
  type NotificationPrefs,
} from "../services/profileService";

const KEY = "my-profile" as const;

export function useMyProfile() {
  return useQuery({ queryKey: [KEY], queryFn: getMyProfile });
}

export function useMyCorrections() {
  return useQuery({ queryKey: [KEY, "corrections"], queryFn: getMyCorrections });
}

/** Saves, refreshes the cache and keeps the top-bar name / photo in sync. */
function useProfileWrite<V>(fn: (v: V) => Promise<MyProfile>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (p) => {
      qc.setQueryData([KEY], p);
      updateStoredUser({ name: p.name, photoDisplayUrl: p.photoDisplayUrl });
    },
  });
}

export const useUpdateMyProfile = () => useProfileWrite(updateMyProfile);
export const useUploadProfilePhoto = () => useProfileWrite(uploadProfilePhoto);

export function useCorrectionsForReview(status: CorrectionStatus, enabled = true) {
  return useQuery({
    queryKey: [KEY, "review", status],
    queryFn: () => getCorrectionsForReview(status),
    enabled,
    refetchInterval: enabled ? 60_000 : false,
  });
}

export function useDecideCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: decideCorrection,
    onSuccess: () => void qc.invalidateQueries({ queryKey: [KEY, "review"] }),
  });
}

export function useCreateCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createCorrection,
    onSuccess: () => void qc.invalidateQueries({ queryKey: [KEY, "corrections"] }),
  });
}

export function useNotificationPrefs() {
  return useQuery({ queryKey: [KEY, "notifications"], queryFn: getNotificationPrefs });
}

/** Toggles save immediately; the switch flips first and rolls back on error. */
export function useUpdateNotificationPref() {
  const qc = useQueryClient();
  const key = [KEY, "notifications"];
  return useMutation({
    mutationFn: updateNotificationPref,
    onMutate: async (change: Partial<NotificationPrefs>) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<NotificationPrefs>(key);
      if (prev) qc.setQueryData(key, { ...prev, ...change });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
  });
}

export const useChangePassword = () => useMutation({ mutationFn: changeMyPassword });

/** Turns 2FA on (with the emailed code) or off (with the password) and patches the cached profile. */
export function useSetTwoFactor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { on: true; otp: string } | { on: false; password: string }) =>
      v.on ? enableTwoFactor(v.otp) : disableTwoFactor(v.password),
    onSuccess: (_r, v) =>
      qc.setQueryData<MyProfile>([KEY], (p) => (p ? { ...p, security: { twoFactor: v.on } } : p)),
  });
}
