import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { LoginNotice } from '@/components/auth/login-notice';
import { Button } from '@/components/ui/button';
import { KeyboardRoom } from '@/components/ui/keyboard-room';
import { Page, PageActions } from '@/components/ui/page';
import type { LoginStatus } from '@/lib/auth/login-mode';
import type { TestId } from '@/lib/test-ids';

/** One step of signing in: its fields over one pinned button that shows when the step is busy. */
export function AuthPage({
  title,
  subtitle,
  status,
  action: { testID, ...action },
  children,
}: {
  title: string;
  subtitle?: string;
  status: LoginStatus;
  action: { testID: TestId; label: string; loadingLabel: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <Page
      screen="auth"
      kind="pushed"
      title={title}
      subtitle={subtitle}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-4 px-5 pb-6 pt-2"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <LoginNotice status={status} />
        {children}
      </ScrollView>
      <PageActions>
        <Button
          {...action}
          testID={testID}
          className="flex-1"
          pinned
          loading={status.kind === 'busy'}
        />
      </PageActions>
      <KeyboardRoom screen="auth" />
    </Page>
  );
}
