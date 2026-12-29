import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

type Frame = { open: boolean; onDismiss: () => void; onExited: () => void };

/** A sheet its page mounts, for one the sheet host has no kind for: it stays until it has slid out, and Android's back closes it. */
export function PageSheet({
  open,
  onDismiss,
  children,
}: {
  open: boolean;
  onDismiss: () => void;
  children: (frame: Frame) => ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => subscription.remove();
  }, [open, onDismiss]);
  if (!mounted) return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
    >
      {children({ open, onDismiss, onExited: () => setMounted(false) })}
    </View>
  );
}
