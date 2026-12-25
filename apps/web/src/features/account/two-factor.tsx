'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { encode } from 'uqr';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { authApi } from '@/lib/auth-client';
import { Form } from './form';
import { CurrentPasswordField } from './password-field';

function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 4 });
  const path = data
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  // Always dark on light, whatever the theme, because cameras expect it.
  return (
    <svg
      role="img"
      aria-label="QR code with your secret key"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-48 rounded-md"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#111" />
    </svg>
  );
}

interface Setup {
  totpURI: string;
  backupCodes: string[];
}

function FinishSetup({ setup, onDone }: { setup: Setup; onDone: () => void }) {
  const secret = new URL(setup.totpURI).searchParams.get('secret');
  return (
    <div className="grid gap-6">
      <div>
        <h3 className="font-semibold">Scan this with your authenticator app</h3>
        <div className="mt-3">
          <QrCode text={setup.totpURI} />
        </div>
        <p className="mt-3 text-sm text-muted">
          Or type this key: <code className="font-mono break-all text-ink">{secret}</code>
        </p>
      </div>
      <div>
        <h3 className="font-semibold">Save your backup codes</h3>
        <p className="mt-1 text-sm text-muted">
          Each works once if you lose your phone. They are not shown again.
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm">
          {setup.backupCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
      </div>
      <Form
        submit="Turn on"
        failure="Two-factor sign-in is not on yet"
        action={(value) => authApi.verifyCode(value('code'))}
        onDone={onDone}
      >
        <Field
          label="Code from your app"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          title="6 digits"
          required
        />
      </Form>
    </div>
  );
}

export function TwoFactor({ isEnabled }: { isEnabled: boolean }) {
  const queryClient = useQueryClient();
  const [setup, setSetup] = useState<Setup | null>(null);
  const refresh = () => {
    setSetup(null);
    void queryClient.invalidateQueries({ queryKey: ['me'] });
  };
  if (setup) {
    return (
      <div className="grid gap-6">
        <FinishSetup setup={setup} onDone={refresh} />
        <Button className="justify-self-start" onClick={() => setSetup(null)}>
          Stop setting up
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-5">
      <p role="status" className="text-sm font-medium">
        {isEnabled ? 'On' : 'Off'}
      </p>
      <Form
        key={String(isEnabled)}
        variant="secondary"
        submit={isEnabled ? 'Turn off' : 'Set up'}
        failure={isEnabled ? 'It is still on' : 'Setup did not start'}
        action={async (value) => {
          const password = value('currentPassword');
          if (!isEnabled) return setSetup(await authApi.enableTwoFactor(password));
          await authApi.disableTwoFactor(password);
          refresh();
        }}
      >
        <CurrentPasswordField />
      </Form>
    </div>
  );
}
