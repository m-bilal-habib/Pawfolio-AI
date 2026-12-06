import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { owner } from './pawfolio';

// =====================================================================
//  The owner's profile (name, photo, email, phone). It lives here so the
//  Profile screen, the Edit Profile screen and the Today header all show
//  the same picture and name. Later this will come from the backend.
// =====================================================================

export type OwnerProfile = {
  name: string;
  email: string;
  phone: string;
  avatarEmoji: string; // used when there is no photo
  photoUri: string | null; // picture taken with the camera / chosen from the gallery
};

type ProfileValue = {
  profile: OwnerProfile;
  setProfile: (next: OwnerProfile) => void;
  notificationsOn: boolean;
  setNotificationsOn: (on: boolean) => void;
};

const ProfileContext = createContext<ProfileValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<OwnerProfile>({
    name: owner.name,
    email: '',
    phone: '',
    avatarEmoji: '😊',
    photoUri: null,
  });
  const [notificationsOn, setNotificationsOn] = useState(true);

  const value = useMemo(
    () => ({ profile, setProfile, notificationsOn, setNotificationsOn }),
    [profile, notificationsOn]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
