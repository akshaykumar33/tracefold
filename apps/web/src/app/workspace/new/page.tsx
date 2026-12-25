import type { Metadata } from 'next';
import { NewWorkspace } from '@/features/workspace/workspace-settings';

export const metadata: Metadata = { title: 'New organization', robots: { index: false } };

export default function NewWorkspacePage() {
  return <NewWorkspace />;
}
