import { Button } from '@/components/ui/button';
import { Sheet, type SheetKindProps } from '@/components/ui/sheet/sheet';
import { Text } from '@/components/ui/text';
import { tid } from '@/lib/test-ids';

export function ConfirmSheet({
  request,
  onPick,
  ...frame
}: SheetKindProps<'confirm'>) {
  return (
    <Sheet
      {...frame}
      size="fit"
      title={request.title}
      actions={
        <>
          <Button
            testID={tid('sheet', 'cancel')}
            className="flex-1"
            pinned
            variant="secondary"
            label={request.cancelLabel ?? 'Keep it'}
            onPress={frame.onDismiss}
          />
          <Button
            testID={tid('sheet', 'confirm')}
            className="flex-1"
            pinned
            variant={request.destructive ? 'destructive' : 'primary'}
            label={request.confirmLabel}
            onPress={() => onPick(true)}
          />
        </>
      }
    >
      {request.message ? (
        <Text className="text-[15px] leading-[21px] text-ink-2">
          {request.message}
        </Text>
      ) : null}
    </Sheet>
  );
}
