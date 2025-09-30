import { PushNotifications } from '@capacitor/push-notifications';

export async function registerPush() {
  console.log('Initializing Push Notifications...');

  // Request permission first
  let permStatus = await PushNotifications.checkPermissions();

  if (permStatus.receive !== 'granted') {
    permStatus = await PushNotifications.requestPermissions();
  }

  if (permStatus.receive !== 'granted') {
    console.log('Push notification permission not granted!');
    return;
  }

  // Register with FCM/APNS
  await PushNotifications.register();

  // On success, you get a token
  PushNotifications.addListener('registration', (token) => {
    console.log('FCM Token:', token.value);
  });

  // On error
  PushNotifications.addListener('registrationError', (err) => {
    console.error('Registration error:', err.error);
  });

  // Handle foreground notifications
  PushNotifications.addListener('pushNotificationReceived', (notification) => {
    console.log('Push received:', notification);
  });

  // Handle when the notification is tapped
  PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
    console.log('Notification action:', notification.actionId, notification.inputValue);
  });
}
