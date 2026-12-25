import { Field } from '@/components/field';

/** The browser checks the length first; the server always checks it again. */
export const NewPasswordField = ({ label = 'Password' }: { label?: string }) => (
  <Field
    label={label}
    name="newPassword"
    type="password"
    autoComplete="new-password"
    required
    minLength={12}
    maxLength={128}
    hint="At least 12 characters. A few unrelated words work well."
  />
);

export const CurrentPasswordField = ({ label = 'Current password' }: { label?: string }) => (
  <Field
    label={label}
    name="currentPassword"
    type="password"
    autoComplete="current-password"
    required
  />
);
