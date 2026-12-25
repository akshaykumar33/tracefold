import type { Metadata } from 'next';
import { History } from '@/features/history/history';

export const metadata: Metadata = { title: 'Reports', robots: { index: false } };

export default function HistoryPage() {
  return <History />;
}
