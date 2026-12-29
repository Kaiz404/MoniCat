'use client';

import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { Menu, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem } from '@ui-sdk/react/menu';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { useTheme } from '@/components/use-theme';
import { SHORTCUT_GROUPS } from '@/lib/keys';
import { THEMES, type ThemePref } from '@/lib/theme';
import { useShellApi } from './shell-context';
import { MeFace } from './me-face';

/**
 * Open while mounted; a close plays the exit first, then hands back to the shell. The shell's overlay
 * state stays the one switch, so `?` and the account name still open and close these.
 */
export function useExit(close: () => void) {
  const [open, setOpen] = useState(true);
  return {
    open,
    onOpenChange: (next: boolean) => {
      if (!next) setOpen(false);
    },
    onOpenChangeComplete: (isOpen: boolean) => {
      if (!isOpen) close();
    },
  };
}

export function ShortcutsDialog() {
  const { run } = useShellApi();
  const exit = useExit(() => run({ kind: 'close' }));
  return (
    <Dialog {...exit}>
      <DialogBackdrop className="scrim scrim-center" />
      <DialogContent className="dialog motion-grow" onKeyDown={(event) => event.stopPropagation()}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <DialogTitle className="dialog-title">Keyboard shortcuts</DialogTitle>
          <DialogClose className="pane-close press" autoFocus aria-label="Close">
            <Icon name="close" size={20} />
            <span className="kbd">Esc</span>
          </DialogClose>
        </header>
        <div className="shortcut-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="caps" style={{ margin: '8px 0 6px' }}>
                {group.title}
              </h3>
              {group.rows.map((row) => (
                <div key={row.label} className="shortcut-row">
                  <span>{row.label}</span>
                  <span className="keys">
                    {row.keys.map((key) => (
                      <span key={key} className="kbd">
                        {key}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <p className="meta" style={{ margin: '18px 0 0' }}>
          Shortcuts rest while you type in a field. G then a letter moves between sections.
        </p>
      </DialogContent>
    </Dialog>
  );
}

export function AccountMenu({ anchor }: { anchor: DOMRect | null }) {
  const { user, run } = useShellApi();
  const { pref, setTheme } = useTheme();
  const menu = useRef<HTMLDivElement>(null);
  const exit = useExit(() => run({ kind: 'close' }));
  // A menu rendered open leaves the focus where it was; the shell opens this one from its name, so Settings takes it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  const wide = anchor ? anchor.width > 120 : true;
  const box = anchor ?? new DOMRect(20, innerHeight - 88, 0, 0);

  return (
    <Menu {...exit} modal={false}>
      <MenuContent
        ref={menu}
        aria-label="Account"
        className="account-menu motion-pop"
        anchor={{ getBoundingClientRect: () => box }}
        side={wide ? 'top' : 'right'}
        align={wide ? 'start' : 'end'}
        sideOffset={wide ? 8 : 12}
        collisionPadding={8}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="account-head">
          <span className="me-tile">
            <MeFace user={user} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column' }}>
            <strong style={{ fontSize: 16 }}>{user.name}</strong>
            <span style={{ fontSize: 13, color: 'var(--color-inactive)' }}>Main currency {user.currency}</span>
          </span>
        </div>
        <MenuItem className="menu-item" onSelect={() => run({ kind: 'go', to: 'settings' })}>
          <Icon name="cog-outline" size={22} />
          Settings
        </MenuItem>
        <div className="menu-item" style={{ cursor: 'default' }}>
          <Icon name="weather-night" size={22} />
          <span style={{ flex: '1 1 auto' }}>Mode</span>
          <MenuRadioGroup
            aria-label="Mode"
            value={pref}
            onValueChange={(value) => {
              const button = menu.current?.querySelector<HTMLElement>(`[data-pref="${value}"]`)?.getBoundingClientRect();
              setTheme(value as ThemePref, button ? { x: button.left + button.width / 2, y: button.top + button.height / 2 } : undefined);
            }}
            render={<span className="seg" />}
          >
            {THEMES.map((theme) => (
              <MenuRadioItem key={theme.pref} value={theme.pref} data-pref={theme.pref} render={<button type="button" />}>
                {theme.label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </div>
        <MenuItem className="menu-item" onSelect={() => run({ kind: 'appearance' })}>
          <Icon name="palette-outline" size={22} />
          Appearance
        </MenuItem>
        <MenuItem className="menu-item" onSelect={() => run({ kind: 'shortcuts' })}>
          <Icon name="keyboard-outline" size={22} />
          <span style={{ flex: '1 1 auto' }}>Shortcuts</span>
          <span className="kbd kbd-on-ink">?</span>
        </MenuItem>
        <span className="menu-rule" aria-hidden="true" />
        <MenuItem className="menu-item" onSelect={() => run({ kind: 'signOut' })}>
          <Icon name="logout" size={22} />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
