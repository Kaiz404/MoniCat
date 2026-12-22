import { Linking } from 'react-native';

import { Text } from '@/components/ui/text';
import { PRIVACY_POLICY_URL, TERMS_URL } from '@/constants/links';
import { tid, type Screen } from '@/lib/test-ids';

export function TermsLine({ screen }: { screen: Screen }) {
  return (
    <Text className="text-center text-[13px] leading-[18px] text-on-field">
      By continuing, you agree to MoniCat&apos;s{' '}
      <Text
        testID={tid(screen, 'terms')}
        accessibilityRole="link"
        className="underline"
        onPress={() => void Linking.openURL(TERMS_URL)}
      >
        Terms
      </Text>{' '}
      and{' '}
      <Text
        testID={tid(screen, 'privacy-policy')}
        accessibilityRole="link"
        className="underline"
        onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
      >
        Privacy policy
      </Text>
      .
    </Text>
  );
}
