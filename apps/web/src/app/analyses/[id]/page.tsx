import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ReportView } from '@/features/report/report-view';
import { env } from '@/server/env';

export const metadata: Metadata = { title: 'Report', robots: { index: false, follow: false } };

export default async function ReportPage({ params }: PageProps<'/analyses/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <ReportView id={id} aiProvider={env().AI_ASSIST_PROVIDER} />;
}
