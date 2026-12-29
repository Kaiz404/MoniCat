import { emailHasAccount } from '@repo/data';
import { BAD_EMAIL } from '@repo/core';
import { router } from 'expo-router';
import { useReducer, useState } from 'react';

import { AuthField } from '@/components/auth/auth-field';
import { AuthPage } from '@/components/auth/auth-page';
import { LoginError } from '@/components/auth/login-notice';
import { loginReducer, checkDetails, initialLoginState } from '@/lib/auth/login-mode';
import { supabase } from '@/lib/supabase/client';
import { tid } from '@/lib/test-ids';

export default function EmailScreen() {
  const [{ status }, dispatch] = useReducer(loginReducer, { ...initialLoginState, mode: 'email' });
  const [email, setEmail] = useState('');
  const busy = status.kind === 'busy';

  const next = async () => {
    const problem = checkDetails('email', { name: '', email, password: '' });
    if (problem) return dispatch({ type: 'rejected', status: problem });
    dispatch({ type: 'started', via: 'password' });
    const address = email.trim();
    try {
      const known = await emailHasAccount(supabase, address);
      dispatch({ type: 'signedIn' });
      router.push({ pathname: known ? '/(auth)/password' : '/(auth)/new-account', params: { email: address } });
    } catch (error) {
      dispatch({ type: 'authFailed', message: error instanceof Error ? error.message : String(error), email: address });
    }
  };

  return (
    <AuthPage
      title="Continue with email"
      status={status}
      action={{
        testID: tid('auth', 'continue'),
        label: 'Continue',
        loadingLabel: 'Checking…',
        onPress: () => void next(),
      }}
    >
      <AuthField
        testID={tid('auth', 'email')}
        label="Email"
        error={status.kind === 'badEmail' ? BAD_EMAIL : undefined}
        icon="email-outline"
        placeholder="you@example.com"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          dispatch({ type: 'edited' });
        }}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => void next()}
        editable={!busy}
      />
      {status.kind === 'failed' ? <LoginError message={status.message} /> : null}
    </AuthPage>
  );
}
