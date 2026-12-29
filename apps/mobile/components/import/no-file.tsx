import { View } from 'react-native';

import { EmptyTile } from '@/components/ui/empty-tile';
import { Page } from '@/components/ui/page';

/** An import step opened without a file, such as after the app restarted. */
export function NoFile({ title }: { title: string }) {
  return (
    <Page
      screen="import"
      kind="pushed"
      title={title}
    >
      <View className="px-5">
        <EmptyTile
          icon="file-outline"
          tone="notice"
          title="No file chosen"
          body="Go back and choose a CSV."
        />
      </View>
    </Page>
  );
}
