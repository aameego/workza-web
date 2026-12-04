import { useState } from "react";
import { Button, Field, Input, showSuccessToast } from "../../design-system";
import { useChangePassword, useSetTwoFactor } from "../../hooks/useProfile";
import { requestTwoFactorCode } from "../../services/profileService";
import { EditDialog } from "./ProfileModals";
import { apiMessage, validatePasswordChange } from "./profileViewModel";

/** Figma 359:44593 (web) / 359:58677 (mobile sheet). */
export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const mutation = useChangePassword();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async () => {
    const err = validatePasswordChange(f);
    if (err) return setError(err);
    try {
      await mutation.mutateAsync(f);
      showSuccessToast("Password updated");
      onClose();
    } catch (e) {
      setError(apiMessage(e, "Could not update your password."));
    }
  };

  return (
    <EditDialog
      title="Change Password"
      intro="Use at least 8 characters with a letter and a number. You stay signed in on this device."
      primary="Update"
      busy={mutation.isPending}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <Field label="Current Password" required htmlFor="pw-current">
        <Input id="pw-current" type="password" autoComplete="current-password" placeholder="Enter here" value={f.currentPassword} onChange={set("currentPassword")} />
      </Field>
      <Field label="New Password" required htmlFor="pw-new">
        <Input id="pw-new" type="password" autoComplete="new-password" placeholder="Enter here" value={f.newPassword} onChange={set("newPassword")} />
      </Field>
      <Field label="Confirm Password" required htmlFor="pw-confirm">
        <Input id="pw-confirm" type="password" autoComplete="new-password" placeholder="Enter here" value={f.confirmPassword} onChange={set("confirmPassword")} />
      </Field>
    </EditDialog>
  );
}

/** 2FA by emailed code (no Figma dialog; follows the Change Password layout). */
export function TwoFactorModal({ enabled, email, onClose }: { enabled: boolean; email: string; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const mutation = useSetTwoFactor();

  const sendCode = async () => {
    setError("");
    setSending(true);
    try {
      await requestTwoFactorCode();
      setSent(true);
      showSuccessToast(`Code sent to ${email}`);
    } catch (e) {
      setError(apiMessage(e, "Could not send the code."));
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    setError("");
    if (enabled ? !value : !/^\d{6}$/.test(value)) return setError(enabled ? "Enter your password." : "Enter the 6-digit code.");
    try {
      await mutation.mutateAsync(enabled ? { on: false, password: value } : { on: true, otp: value });
      showSuccessToast(enabled ? "2FA turned off" : "2FA turned on");
      onClose();
    } catch (e) {
      setValue("");
      setError(apiMessage(e, "Could not update 2FA."));
    }
  };

  if (enabled) {
    return (
      <EditDialog
        title="2FA Authentication"
        intro={`2FA is on. Each sign-in asks for a code sent to ${email}. Enter your password to turn it off.`}
        primary="Turn off 2FA"
        busy={mutation.isPending}
        error={error}
        onSubmit={() => void submit()}
        onClose={onClose}
      >
        <Field label="Password" required htmlFor="tfa-password">
          <Input id="tfa-password" type="password" autoComplete="current-password" placeholder="Enter here" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      </EditDialog>
    );
  }

  return (
    <EditDialog
      title="2FA Authentication"
      intro={`Add a second step to sign-in: after your password, enter a code we email to ${email}.`}
      primary="Turn on 2FA"
      busy={mutation.isPending}
      error={error}
      onSubmit={() => (sent ? void submit() : setError("Send a code to your email first."))}
      onClose={onClose}
    >
      <div className="flex items-end gap-3 max-md:flex-col max-md:items-stretch">
        <Field label="Verification code" required htmlFor="tfa-code" className="flex-1">
          <Input
            id="tfa-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder={sent ? "6-digit code" : "Send a code first"}
            disabled={!sent}
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <Button variant="secondary" disabled={sending} onClick={() => void sendCode()}>
          {sending ? "Sending…" : sent ? "Resend code" : "Send code"}
        </Button>
      </div>
    </EditDialog>
  );
}
