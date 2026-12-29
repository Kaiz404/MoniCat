import { Redirect, Stack } from 'expo-router';

export default function DebugLayout() {
  // Profile links here only in development, but a monicat://debug link reaches any build.
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="index"
        options={{ title: 'Debug' }}
      />
      <Stack.Screen
        name="cat"
        options={{ title: 'Moni the cat' }}
      />
    </Stack>
  );
}
