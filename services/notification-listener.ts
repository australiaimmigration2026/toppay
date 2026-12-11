import { NativeModules, Platform } from 'react-native';

import { auth } from '@/services/firebase';

type NativeNotificationQueue = {
  hasAccess(): Promise<boolean>;
  openSettings(): Promise<void>;
  setOwner(uid: string | null, refreshToken: string | null): Promise<void>;
};

function nativeQueue(): NativeNotificationQueue | null {
  return Platform.OS === 'android' ? NativeModules.ToppayNotificationQueue ?? null : null;
}

export async function hasNotificationAccess(): Promise<boolean> {
  const module = nativeQueue();
  if (!module) throw new Error('NATIVE_NOTIFICATION_LISTENER_MISSING');
  return module.hasAccess();
}

export async function openNotificationAccessSettings(): Promise<void> {
  const module = nativeQueue();
  if (!module) throw new Error('NATIVE_NOTIFICATION_LISTENER_MISSING');
  await module.openSettings();
}

export async function setNotificationOwner(uid: string | null): Promise<void> {
  const user = auth.currentUser;
  await nativeQueue()?.setOwner(uid, uid && user?.uid === uid ? user.refreshToken : null);
}
