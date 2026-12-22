import type { Metadata } from 'next';
import { ProfileSection } from '@/components/settings/profile-section';

export const metadata: Metadata = { title: 'Settings | MoniCat' };

export default function SettingsPage() {
  return <ProfileSection />;
}
