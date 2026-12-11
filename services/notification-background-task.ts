import { Platform } from 'react-native';

const TASK_NAME = 'toppay-notification-upload';
let TaskManager: typeof import('expo-task-manager') | null = null;

if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    TaskManager = require('expo-task-manager');
  } catch (error) {
    // An older installed APK can load newer JavaScript without these native modules.
    console.warn('Background notification upload requires a rebuilt APK', error);
  }
}

if (TaskManager) {
  TaskManager.isTaskRegisteredAsync(TASK_NAME)
    .then(async (registered) => {
      if (registered) await TaskManager?.unregisterTaskAsync(TASK_NAME);
    })
    .catch((error) => {
      console.warn('Failed to remove legacy notification upload task', error);
    });
}
