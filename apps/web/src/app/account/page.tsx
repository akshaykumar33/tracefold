import type { Metadata } from 'next';
import { AccountSettings } from '@/features/account/account-settings';

export const metadata: Metadata = { title: 'Account', robots: { index: false } };

export default function AccountSettingsPage() {
  return <AccountSettings />;
}
