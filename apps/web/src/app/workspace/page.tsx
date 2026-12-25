import type { Metadata } from 'next';
import { WorkspaceSettings } from '@/features/workspace/workspace-settings';

export const metadata: Metadata = { title: 'Workspace', robots: { index: false } };

export default function WorkspaceSettingsPage() {
  return <WorkspaceSettings />;
}
