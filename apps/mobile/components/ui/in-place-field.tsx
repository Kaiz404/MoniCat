import {
  amountDraft,
  currencyDecimals,
  fitTypedAmount,
  parseTypedAmount,
} from '@repo/core';
import { minorToDecimal, type MinorAmount } from '@repo/types';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  BackHandler,
  Keyboard,
  TextInput,
  View,
  type LayoutChangeEvent,
  type TextInputProps,
  type TextInputInstance,
  type ViewInstance,
} from 'react-native';
import Animated, {
  Easing,
  LayoutAnimationConfig,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { usePageLift } from '@/components/ui/page';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { askingToDiscard } from '@/hooks/use-discard-guard';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { glyphOn, withAlpha } from '@/lib/theme/glyph-on';
import { springs } from '@repo/design';
import { tid, type TestId } from '@/lib/test-ids';
import { showToast } from '@/lib/toast/toast-store';

const FADE_OUT_MS = 160;
const FADE_IN = {
  duration: 200,
  easing: Easing.bezier(0.23, 1, 0.32, 1),
  reduceMotion: ReduceMotion.Never,
};
// Linear against the ease-out coming in, so what both faces share barely dips.
const FADE_OUT = {
  duration: FADE_OUT_MS,
  easing: Easing.linear,
  reduceMotion: ReduceMotion.Never,
};

/** Under Reduce Motion fades still run; travel keeps the System default, which jumps to the end. */
function appear({
  scale = 1,
  x = 0,
  delay = 0,
}: { scale?: number; x?: number; delay?: number } = {}) {
  return () => {
    'worklet';
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: x }, { scale }],
      },
      animations: {
        opacity: withDelay(delay, withTiming(1, FADE_IN)),
        transform: [
          {
            translateX: withDelay(
              delay,
              withSpring(0, springs.sheet),
            ),
          },
          { scale: withDelay(delay, withSpring(1, springs.sheet)) },
        ],
      },
    };
  };
}

/** A timing, never a spring: the view stays in the way of touches until its animation ends. */
const FADES_OUT = () => {
  'worklet';
  return {
    initialValues: { opacity: 1 },
    animations: { opacity: withTiming(0, FADE_OUT) },
  };
};

const REST_IN = appear({ scale: 0.985 });
const EDIT_IN = appear();
const FIELD_IN = appear({ scale: 0.98 });
const CANCEL_IN = appear({ x: 12, delay: 30 });
const SAVE_IN = appear({ x: 12, delay: 70 });
const HINT_IN = appear({ delay: 60 });

const GROWS_FROM_VALUE = { transformOrigin: 'left center' };
const UNMEASURED = -1;

type Group = {
  editing: TestId | null;
  setEditing: (id: TestId | null) => void;
  onDraftChanged?: (changed: boolean) => void;
};

const GroupContext = createContext<Group | null>(null);

export function InPlaceGroup({
  editing: controlled,
  onEditingChange,
  onDraftChanged,
  children,
}: {
  editing?: TestId | null;
  onEditingChange?: (id: TestId | null) => void;
  onDraftChanged?: (changed: boolean) => void;
  children: ReactNode;
}) {
  const [own, setOwn] = useState<TestId | null>(null);
  const editing = controlled === undefined ? own : controlled;
  const setEditing = useCallback(
    (id: TestId | null) => {
      if (controlled === undefined) setOwn(id);
      onDraftChanged?.(false);
      onEditingChange?.(id);
    },
    [controlled, onEditingChange, onDraftChanged],
  );
  const group = useMemo(
    () => ({ editing, setEditing, onDraftChanged }),
    [editing, setEditing, onDraftChanged],
  );
  return (
    <GroupContext.Provider value={group}>
      {children}
    </GroupContext.Provider>
  );
}

function useGroup(): Group {
  const group = useContext(GroupContext);
  if (!group)
    throw new Error('InPlaceField needs an InPlaceGroup above it');
  return group;
}

export type Saved = { undo: () => void; text?: string };
type Save<T> = (value: T) => Saved | void | Promise<Saved | void>;
type Hint<T> = ReactNode | ((value: T | null) => ReactNode);

type EditableOptions = {
  className?: string;
  pencil?: boolean;
  pressedClassName?: string;
  accessibilityLabel?: string;
};

type InPlaceSlots = {
  editable: (
    value: ReactNode,
    options?: EditableOptions,
  ) => ReactElement;
  editor: ReactElement | null;
  open: () => void;
  /** The amount typed so far, null while it can't be saved. */
  typed: MinorAmount | null;
  draft: string;
  setDraft: (text: string) => void;
};

type Common = {
  /** Parts are `<testID>.edit`, `.input`, `.cancel` and `.save`. */
  testID: TestId;
  /** Sentence-case noun: TalkBack reads "Edit amount" and "Amount, editing"; the toast says "Amount saved". */
  label: string;
  onCancel?: () => void;
  /** The text colour of a coloured card the field sits on. It then draws in that colour, 52 tall. */
  ink?: string;
  children: ReactNode | ((slots: InPlaceSlots) => ReactNode);
};

type AmountFieldProps = Common & {
  kind: 'amount';
  value: MinorAmount | null;
  currency: string;
  prefix: string;
  whole?: boolean;
  signed?: boolean;
  /** Exclusive, in minor units. */
  max?: number;
  hint?: Hint<MinorAmount>;
  onDraftChange?: (value: MinorAmount | null) => void;
  onSave: Save<MinorAmount>;
};

type TextFieldProps = Common & {
  kind: 'text';
  value: string;
  required?: boolean;
  maxLength?: number;
  placeholder?: string;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  hint?: Hint<string>;
  onSave: Save<string>;
};

type InPlaceFieldProps = AmountFieldProps | TextFieldProps;

function typedAmount(
  draft: string,
  { currency, whole, signed, max }: AmountFieldProps,
): MinorAmount | null {
  const minor = parseTypedAmount(draft, currency, {
    signed,
    allowZero: signed,
    max,
  });
  return minor !== null && whole && minor % 100 !== 0 ? null : minor;
}

function initialDraft(props: InPlaceFieldProps): string {
  if (props.kind !== 'amount') return props.value;
  if (props.value === null) return '';
  if (currencyDecimals(props.currency) === 0)
    return amountDraft(props.value, props.currency);
  return props.whole
    ? String(Math.trunc(props.value / 100))
    : minorToDecimal(props.value);
}

type Bound = {
  hint: ReactNode;
  commit: (() => ReturnType<Save<never>>) | null;
  typed: MinorAmount | null;
};

function bind(props: InPlaceFieldProps, draft: string): Bound {
  if (props.kind === 'amount') {
    const typed = typedAmount(draft, props);
    // An untouched draft keeps the stored amount: yen with stray cents shows rounded but must not be rewritten.
    const value =
      typed !== null &&
      props.value !== null &&
      draft === initialDraft(props)
        ? props.value
        : typed;
    return {
      hint:
        typeof props.hint === 'function'
          ? props.hint(value)
          : props.hint,
      commit: value === null ? null : () => props.onSave(value),
      typed: value,
    };
  }
  const text = draft.trim();
  const value = props.required && !text ? null : text;
  return {
    hint:
      typeof props.hint === 'function'
        ? props.hint(value)
        : props.hint,
    commit: value === null ? null : () => props.onSave(value),
    typed: null,
  };
}

function lowerFirst(text: string) {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The frame's height is always a number once measured, so a face commits under the old height and
 * siblings reflow with the spring. It clips only while moving: at rest a value may reach outside it.
 */
export function InPlaceField(given: InPlaceFieldProps) {
  const props =
    given.kind === 'amount' &&
    !given.whole &&
    currencyDecimals(given.currency) === 0
      ? { ...given, whole: true }
      : given;
  const tokens = useThemeTokens();
  const group = useGroup();
  const { testID, label } = props;
  const editing = group.editing === testID;
  const [draft, setDraft] = useState(() => initialDraft(props));
  const [wasEditing, setWasEditing] = useState(editing);
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (editing) setDraft(initialDraft(props));
  }

  const height = useSharedValue(UNMEASURED);
  const target = useSharedValue(UNMEASURED);
  const frame = useAnimatedStyle(() => {
    const now = height.get();
    if (now === UNMEASURED) return {};
    return {
      height: now,
      overflow: now === target.get() ? 'visible' : 'hidden',
    };
  });
  const refitRef = useRef<(() => void) | null>(null);
  const afterMotion = useCallback(() => refitRef.current?.(), []);
  const measured = useRef(false);
  const onFaceLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
    target.set(next);
    if (!measured.current) {
      measured.current = true;
      height.set(next);
      return;
    }
    height.set(
      withSpring(next, springs.sheet, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(afterMotion);
      }),
    );
  };

  const draftChanged = editing && draft !== initialDraft(props);
  const { onDraftChanged } = group;
  useEffect(() => {
    if (editing) onDraftChanged?.(draftChanged);
  }, [editing, draftChanged, onDraftChanged]);

  const bound = bind(props, draft);
  const { setEditing } = group;
  const open = useCallback(
    () => setEditing(testID),
    [setEditing, testID],
  );
  const { onCancel } = props;
  const cancel = useCallback(() => {
    setEditing(null);
    onCancel?.();
  }, [setEditing, onCancel]);

  const { commit } = bound;
  const save = commit
    ? () => {
        setEditing(null);
        const fail = (error: unknown) =>
          showToast({
            text:
              error instanceof Error
                ? error.message
                : "Couldn't save that",
            tone: 'removed',
          });
        try {
          void Promise.resolve(commit()).then((saved) => {
            if (saved)
              showToast({
                text: saved.text ?? `${label} saved`,
                undo: saved.undo,
              });
          }, fail);
        } catch (error) {
          fail(error);
        }
      }
    : null;

  const editable: InPlaceSlots['editable'] = (
    value,
    options = {},
  ) => {
    const busy = group.editing !== null;
    return (
      <Press
        testID={tid(testID, 'edit')}
        accessibilityLabel={
          options.accessibilityLabel ?? `Edit ${lowerFirst(label)}`
        }
        accessibilityHint="Opens the keyboard"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        pressedScale={options.pressedClassName ? 0.97 : 1}
        pressedClassName={
          options.pressedClassName ?? 'bg-transparent'
        }
        className={
          options.className ??
          'min-h-11 max-w-full flex-row items-center gap-2 self-start'
        }
        onPress={open}
      >
        <View
          className={
            options.className
              ? 'min-w-0 flex-1'
              : 'min-w-0 flex-shrink'
          }
        >
          {value}
        </View>
        {options.pencil === false ? null : (
          <Animated.View
            className="h-8 w-8 items-center justify-center rounded-full bg-sand"
            style={{
              opacity: busy ? 0 : 1,
              transitionProperty: 'opacity',
              transitionDuration: FADE_OUT_MS,
            }}
          >
            <IconSymbol
              name="pencil-outline"
              size={16}
              color={tokens.foreground}
            />
          </Animated.View>
        )}
      </Press>
    );
  };

  const editor = editing ? (
    <Editor
      field={props}
      draft={draft}
      onDraft={(text) =>
        setDraft(
          props.kind === 'amount'
            ? fitTypedAmount(text, props.currency)
            : text,
        )
      }
      bound={bound}
      onCancel={cancel}
      onSave={save}
      refitRef={refitRef}
    />
  ) : null;

  return (
    <LayoutAnimationConfig
      skipEntering
      skipExiting
    >
      <Animated.View style={frame}>
        <Animated.View
          key={editing ? 'editing' : 'rest'}
          onLayout={onFaceLayout}
          entering={editing ? EDIT_IN : REST_IN}
          exiting={FADES_OUT}
          style={GROWS_FROM_VALUE}
        >
          {typeof props.children === 'function'
            ? props.children({
                editable,
                editor,
                open,
                typed: bound.typed,
                draft,
                setDraft,
              })
            : (editor ?? editable(props.children))}
        </Animated.View>
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

/** Moving between fields can close and reopen the keyboard, so a hide before this field's own show does not count. */
function useCancelOnDismiss(cancel: () => void) {
  // Subscribed once per open field: a fresh subscription would forget the keyboard already shown.
  const latest = useRef(cancel);
  useEffect(() => {
    latest.current = cancel;
  });
  useEffect(() => {
    let shown = false;
    const show = Keyboard.addListener('keyboardDidShow', () => {
      shown = true;
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      if (shown && !askingToDiscard()) latest.current();
    });
    const back = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        latest.current();
        return true;
      },
    );
    return () => {
      show.remove();
      hide.remove();
      back.remove();
    };
  }, []);
}

const KEYBOARD_GAP = 12;

/** A measure can land mid-spring, so it asks where the controls sit with no lift: repeating one never lifts further. */
function useClearKeyboard(refitRef: RefObject<(() => void) | null>) {
  const controls = useRef<ViewInstance>(null);
  const lift = usePageLift();
  const latestLift = useRef(lift);
  latestLift.current = lift;
  const lifted = useRef(0);
  const fit = useCallback(() => {
    const keyboard = Keyboard.metrics();
    if (!keyboard) return;
    controls.current?.measureInWindow((_x, y, _width, height) => {
      const needed =
        y +
        latestLift.current.current() +
        height +
        KEYBOARD_GAP -
        keyboard.screenY;
      if (needed <= lifted.current) return;
      lifted.current = needed;
      latestLift.current.to(needed);
    });
  }, []);
  useEffect(() => {
    refitRef.current = fit;
    const show = Keyboard.addListener('keyboardDidShow', fit);
    return () => {
      refitRef.current = null;
      show.remove();
      latestLift.current.to(0);
    };
  }, [fit, refitRef]);
  return { controls, onControlsLayout: fit };
}

function Editor({
  field,
  draft,
  onDraft,
  bound: { hint, typed },
  onCancel,
  onSave,
  refitRef,
}: {
  field: InPlaceFieldProps;
  draft: string;
  onDraft: (text: string) => void;
  bound: Bound;
  onCancel: () => void;
  onSave: (() => void) | null;
  refitRef: RefObject<(() => void) | null>;
}) {
  const tokens = useThemeTokens();
  const { testID, label } = field;
  const amount = field.kind === 'amount';
  const { ink } = field;
  const wash = ink ? { backgroundColor: withAlpha(ink, 0.16) } : undefined;
  const ownInk = ink ? { color: ink } : undefined;

  // Android hands focus to the page's next input, keyboard and all, when a focused input is
  // removed. A blur sent with the close lands after the removal, so the field closes on the blur.
  const inputRef = useRef<TextInputInstance>(null);
  const settled = useRef(false);
  const afterBlur = useRef<(() => void) | null>(null);
  const close = useCallback((action: () => void) => {
    if (settled.current) return;
    settled.current = true;
    const input = inputRef.current;
    if (!input?.isFocused()) return action();
    afterBlur.current = action;
    input.blur();
  }, []);
  const finish = (action: (() => void) | null) => () => {
    if (action) close(action);
  };
  const cancel = useCallback(
    () => close(onCancel),
    [close, onCancel],
  );
  useCancelOnDismiss(cancel);
  const { controls, onControlsLayout } = useClearKeyboard(refitRef);

  // Android's autoFocus asks once, as the input attaches; refused then, as on the Review card, no keyboard comes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input || input.isFocused()) return;
      console.log('[InPlaceField] autoFocus missed, focusing', testID);
      input.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [testID]);

  const onDraftChange =
    field.kind === 'amount' ? field.onDraftChange : undefined;
  useEffect(() => {
    onDraftChange?.(typed);
  }, [onDraftChange, typed]);
  useEffect(() => () => onDraftChange?.(null), [onDraftChange]);

  const buttons = (
    <>
      <Animated.View entering={CANCEL_IN}>
        <Press
          testID={tid(testID, 'cancel')}
          accessibilityLabel="Cancel"
          pressedClassName={ink ? 'bg-on-category/10' : 'bg-hairline'}
          className={`h-11 w-11 items-center justify-center rounded-full ${ink ? '' : 'bg-sand'}`}
          style={wash}
          onPress={cancel}
        >
          <IconSymbol
            name="close"
            size={20}
            color={ink ?? tokens.foreground}
          />
        </Press>
      </Animated.View>
      <Animated.View entering={SAVE_IN}>
        <Press
          testID={tid(testID, 'save')}
          accessibilityLabel="Save"
          accessibilityState={{ disabled: !onSave }}
          disabled={!onSave}
          pressedClassName={ink ? 'bg-on-category/10' : 'bg-primary-pressed'}
          className={`h-11 w-11 items-center justify-center rounded-full ${ink ? '' : onSave ? 'bg-primary' : 'bg-inactive'}`}
          style={ink ? { backgroundColor: onSave ? ink : withAlpha(ink, 0.4) } : undefined}
          onPress={finish(onSave)}
        >
          <IconSymbol
            name="check"
            size={22}
            color={ink ? glyphOn(ink) : tokens.primaryForeground}
          />
        </Press>
      </Animated.View>
    </>
  );

  const input = (
    <TextInput
      ref={inputRef}
      testID={tid(testID, 'input')}
      accessibilityLabel={`${label}, editing`}
      autoFocus
      value={draft}
      onChangeText={onDraft}
      onBlur={() => {
        const action = afterBlur.current;
        afterBlur.current = null;
        if (action) action();
        else if (!askingToDiscard()) cancel();
      }}
      onSubmitEditing={finish(onSave)}
      submitBehavior="submit"
      returnKeyType="done"
      keyboardType={
        field.kind !== 'amount'
          ? 'default'
          : field.signed
            ? 'numeric'
            : field.whole
              ? 'number-pad'
              : 'decimal-pad'
      }
      maxLength={field.kind === 'amount' ? 12 : field.maxLength}
      placeholder={
        field.kind === 'amount' ? undefined : field.placeholder
      }
      autoCapitalize={
        field.kind === 'amount' ? 'none' : field.autoCapitalize
      }
      placeholderTextColor={tokens.muted}
      cursorColor={ink ?? tokens.foreground}
      selectionColor={ink ?? tokens.foreground}
      className={
        amount && ink
          ? 'h-full min-w-0 flex-1 p-0 font-display-bold text-[24px] leading-[30px] text-foreground'
          : amount
          ? 'h-full min-w-0 flex-1 p-0 font-display-bold text-[40px] leading-[44px] text-foreground'
          : 'h-full min-w-0 flex-1 p-0 font-display-semibold text-[18px] leading-[22px] text-foreground'
      }
      style={[amount ? { fontVariant: ['tabular-nums'] } : null, ownInk]}
    />
  );

  return (
    <View className="gap-1.5">
      <View
        ref={controls}
        onLayout={onControlsLayout}
        className="flex-row items-center gap-2"
      >
        <Animated.View
          entering={FIELD_IN}
          className={`min-w-0 flex-1 flex-row items-center gap-1 rounded-field border-2 px-3.5 ${ink ? '' : 'border-foreground bg-card'} ${amount && !ink ? 'h-16' : 'h-[52px]'}`}
          style={[GROWS_FROM_VALUE, ink ? { borderColor: ink } : null, wash]}
        >
          {field.kind === 'amount' ? (
            <Text
              className={ink ? 'font-display-semibold text-[15px] leading-5' : 'font-display-bold text-[28px] leading-[32px] text-muted'}
              style={ownInk}
            >
              {field.prefix}
            </Text>
          ) : null}
          {input}
        </Animated.View>
        {buttons}
      </View>
      {hint ? (
        <Animated.View
          entering={HINT_IN}
          exiting={FADES_OUT}
        >
          {typeof hint === 'string' ? (
            <Text
              variant="meta"
              accessibilityLiveRegion="polite"
              className="text-muted"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {hint}
            </Text>
          ) : (
            hint
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}
