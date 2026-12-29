import { router, useLocalSearchParams } from 'expo-router';
import { useReducer, useRef, useState } from 'react';
import { type TextInputInstance } from 'react-native';

import { AuthField } from '@/components/auth/auth-field';
import { AuthPage } from '@/components/auth/auth-page';
import { LoginError } from '@/components/auth/login-notice';
import { PasswordField } from '@/components/auth/password-field';
import { useAuth } from '@/lib/auth/auth-context';
import { checkDetails, loginReducer } from '@/lib/auth/login-mode';
import { tid } from '@/lib/test-ids';

export default function NewAccountScreen() {
  const { signUp } = useAuth();
  const email = useLocalSearchParams<{ email: string }>().email ?? '';
  const [{ status }, dispatch] = useReducer(loginReducer, { mode: 'createAccount', status: { kind: 'idle' } });
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInputInstance>(null);
  const busy = status.kind === 'busy';

  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    dispatch({ type: 'edited' });
  };

  const submit = async () => {
    const problem = checkDetails('createAccount', { name, email, password });
    if (problem) return dispatch({ type: 'rejected', status: problem });
    dispatch({ type: 'started', via: 'password' });
    const { error, session } = await signUp(email, password, name.trim());
    if (error) return dispatch({ type: 'authFailed', message: error.message, email });
    dispatch({ type: 'signedIn' });
    if (!session) router.replace({ pathname: '/(auth)/password', params: { email, confirm: '1' } });
  };

  return (
    <AuthPage
      title="Create your account"
      subtitle={email}
      status={status}
      action={{
        testID: tid('auth', 'create-account'),
        label: 'Create account',
        loadingLabel: 'Creating account…',
        onPress: () => void submit(),
      }}
    >
      <AuthField
        testID={tid('auth', 'name')}
        label="Name"
        placeholder="How should Moni greet you?"
        value={name}
        onChangeText={edit(setName)}
        autoFocus
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
      />
      <PasswordField
        ref={passwordRef}
        creating
        value={password}
        onChangeText={edit(setPassword)}
        onSubmitEditing={() => void submit()}
        editable={!busy}
      />
      {status.kind === 'failed' ? <LoginError message={status.message} /> : null}
    </AuthPage>
  );
}
