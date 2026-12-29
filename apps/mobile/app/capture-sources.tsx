import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { NotificationsDenied, PermissionRow } from '@/components/capture-sources/permission-row';
import { KeepCaptureRunning } from '@/components/capture-sources/keep-capture-running';
import { useCaptureAlert } from '@/components/capture-sources/use-capture-alert';
import { useCaptureHealth } from '@/components/capture-sources/use-capture-health';
import { useLinkedApps } from '@/components/capture-sources/use-linked-apps';
import { usePhoneAccess } from '@/components/capture-sources/use-phone-access';
import { Banner } from '@/components/ui/banner';
import { ListCard, ListSection } from '@/components/ui/list-card';
import { NavRow } from '@/components/ui/nav-row';
import { Page, PageScroll } from '@/components/ui/page';
import { retryCaptures } from '@/lib/ai/queue-processor';
import { tid } from '@/lib/test-ids';

export default function CaptureSourcesScreen() {
  const { access, change } = usePhoneAccess();
  const { apps } = useLinkedApps();
  const { unreached } = useCaptureHealth();
  const alertCheck = useCaptureAlert();
  const captureAlert = alertCheck === 'checking' ? null : alertCheck;
  const denied = Platform.OS === 'android' && access.notifications === 'off';

  return (
    <Page
      headerScrolls
      screen="sources"
      kind="pushed"
      title="Permissions"
    >
      <PageScroll
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-10"
        showsVerticalScrollIndicator={false}
      >
        {captureAlert && captureAlert.alert.kind !== 'access_off' ? (
          <Banner
            tone="syncError"
            title={captureAlert.title}
            body={captureAlert.body}
            action={{
              testID: tid('sources', 'capture-alert', 'fix'),
              label: captureAlert.actionLabel,
              onPress: captureAlert.fix,
            }}
          />
        ) : null}

        {unreached.total > 0 ? (
          <Banner
            tone="syncError"
            title={`${unreached.total} ${unreached.total === 1 ? "capture couldn't" : "captures couldn't"} reach Moni.`}
            body="Moni tried for 7 days and stopped. Nothing was added."
            action={{
              testID: tid('sources', 'unreached', 'retry'),
              label: 'Retry',
              onPress: () => void retryCaptures(),
            }}
          />
        ) : null}

        <View className="gap-2">
          <ListSection label="Phone access">
            {denied ? (
              <NotificationsDenied
                onOpenSettings={() => void change('notifications')}
                onByHand={() => router.push('/transaction/new')}
              />
            ) : (
              <PermissionRow
                testID={tid('sources', 'notifications')}
                icon="bell-outline"
                title="Notifications"
                state={access.notifications}
                onChange={() => void change('notifications')}
              />
            )}
            <PermissionRow
              testID={tid('sources', 'location')}
              icon="map-marker"
              title="Location"
              state={access.location}
              onChange={() => void change('location')}
            />
            <PermissionRow
              testID={tid('sources', 'camera')}
              icon="camera-outline"
              title="Camera"
              state={access.camera}
              onChange={() => void change('camera')}
            />
            <PermissionRow
              testID={tid('sources', 'microphone')}
              icon="microphone"
              title="Microphone"
              state={access.microphone}
              onChange={() => void change('microphone')}
            />
          </ListSection>
        </View>

        {Platform.OS === 'android' && apps.length === 0 ? (
          <ListCard>
            <NavRow
              testID={tid('sources', 'link-app')}
              icon="link-variant"
              title="Link an app"
              onPress={() => router.push('/wallets')}
            />
          </ListCard>
        ) : null}

        {Platform.OS === 'android' && (apps.length > 0 || access.notifications === 'on') ? (
          <KeepCaptureRunning />
        ) : null}
      </PageScroll>
    </Page>
  );
}
