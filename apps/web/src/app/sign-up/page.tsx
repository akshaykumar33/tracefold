import type { Metadata } from 'next';
import { SignUp } from '@/features/account/sign-up';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };

export default function SignUpPage() {
  return <SignUp />;
}
