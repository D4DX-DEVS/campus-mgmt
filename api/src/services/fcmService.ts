import admin from 'firebase-admin';

let initialized = false;

function ensureInitialized() {
  if (initialized) return;
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    console.warn(
      '[FCM] FIREBASE_SERVICE_ACCOUNT_JSON not set — push notifications disabled.',
    );
    return;
  }
  try {
    const serviceAccount = JSON.parse(serviceAccountJson);
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    initialized = true;
    console.log('[FCM] Firebase Admin initialized');
  } catch (err) {
    console.error('[FCM] Failed to initialize Firebase Admin:', err);
  }
}

/**
 * Send a push notification to a list of FCM device tokens.
 * Silently ignores if FCM is not configured.
 */
export async function sendPushNotification(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  ensureInitialized();
  if (!initialized || tokens.length === 0) return;

  // Split into batches of 500 (FCM multicast limit)
  const BATCH = 500;
  for (let i = 0; i < tokens.length; i += BATCH) {
    const batch = tokens.slice(i, i + BATCH);
    try {
      const response = await admin.messaging().sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
        data,
        android: { priority: 'high' },
        apns: {
          payload: { aps: { sound: 'default' } },
        },
      });
      if (response.failureCount > 0) {
        console.warn(
          `[FCM] ${response.failureCount} of ${batch.length} messages failed`,
        );
      }
    } catch (err) {
      console.error('[FCM] sendEachForMulticast error:', err);
    }
  }
}
