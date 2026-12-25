import type { Metadata } from 'next';
import { AcceptInvitation } from '@/features/workspace/accept-invitation';

export const metadata: Metadata = { title: 'Invitation', robots: { index: false } };

export default function AcceptInvitationPage() {
  return <AcceptInvitation />;
}
