import {useCallback, useEffect, useState} from 'react';
import {useI18n, withLocaleParam} from '../../i18n';

export type PushNotificationState =
  | 'checking'
  | 'unsupported'
  | 'ios-needs-install'
  | 'blocked'
  | 'off'
  | 'on';

function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touch = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  if (!isIos) return false;
  const standalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    Boolean((navigator as Navigator & {standalone?: boolean}).standalone);
  return !standalone;
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  let base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const rem = base64.length % 4;
  if (rem === 2) base64 += '==';
  else if (rem === 3) base64 += '=';
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function usePushNotifications() {
  const {locale, t} = useI18n();
  const [state, setState] = useState<PushNotificationState>('checking');
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeSub, setActiveSub] = useState<PushSubscription | null>(null);

  const checkCurrentStatus = useCallback(async () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      setState('unsupported');
      return;
    }
    const hasNotification = typeof window.Notification !== 'undefined';
    const hasPush = typeof window.PushManager !== 'undefined';
    const hasSw = Boolean(navigator.serviceWorker);

    if (!hasNotification || !hasPush || !hasSw) {
      setState(isIosNonStandalone() ? 'ios-needs-install' : 'unsupported');
      return;
    }

    try {
      await navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'});
    } catch {}

    if (window.Notification.permission === 'denied') {
      setActiveSub(null);
      setState('blocked');
      return;
    }

    if (window.Notification.permission !== 'granted') {
      setActiveSub(null);
      setState('off');
      return;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) {
        setActiveSub(null);
        setState('off');
        return;
      }
      const res = await window.fetch(withLocaleParam('./api/push/status', locale), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({endpoint: sub.endpoint}),
      });
      const data = (await res.json().catch(() => ({}))) as {subscribed?: boolean};
      if (res.ok && data.subscribed) {
        setActiveSub(sub);
        setState('on');
      } else {
        await sub.unsubscribe().catch(() => {});
        setActiveSub(null);
        setState('off');
      }
    } catch {
      setActiveSub(null);
      setState('off');
    }
  }, [locale]);

  useEffect(() => {
    void checkCurrentStatus();
  }, [checkCurrentStatus]);

  const setPushEnabled = useCallback(
    async (nextEnabled: boolean) => {
      if (isBusy) return;
      setIsBusy(true);
      setFeedback(null);

      if (!nextEnabled) {
        try {
          const endpoint = activeSub?.endpoint;
          if (activeSub) {
            await activeSub.unsubscribe().catch(() => {});
          }
          if (endpoint) {
            await window.fetch(withLocaleParam('./api/push/unsubscribe', locale), {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({endpoint}),
            });
          }
          setActiveSub(null);
          setState('off');
        } catch {
          setFeedback(t('pushOffFailed'));
        } finally {
          setIsBusy(false);
        }
        return;
      }

      let created: PushSubscription | null = null;
      try {
        const perm = await window.Notification.requestPermission();
        if (perm === 'denied') {
          setActiveSub(null);
          setState('blocked');
          return;
        }
        if (perm !== 'granted') {
          setActiveSub(null);
          setState('off');
          return;
        }

        const cfgRes = await window.fetch(withLocaleParam('./api/push/config', locale), {
          headers: {Accept: 'application/json'},
        });
        const cfg = (await cfgRes.json()) as {ok?: boolean; publicKey?: string};
        if (!cfgRes.ok || !cfg.publicKey) {
          throw new Error(t('pushKeyFailed'));
        }

        const reg = await navigator.serviceWorker.ready;
        created = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeBase64Url(cfg.publicKey),
        });

        const subRes = await window.fetch(withLocaleParam('./api/push/subscribe', locale), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            endpoint: created.endpoint,
            keys: {
              p256dh: encodeBase64Url(created.getKey('p256dh')),
              auth: encodeBase64Url(created.getKey('auth')),
            },
          }),
        });
        if (!subRes.ok) {
          throw new Error(t('pushSaveFailed'));
        }

        setActiveSub(created);
        setState('on');
        setFeedback(t('pushEnabled'));
      } catch (err) {
        if (created) {
          await created.unsubscribe().catch(() => {});
        }
        setActiveSub(null);
        setState('off');
        setFeedback(err instanceof Error ? err.message : t('pushEnableFailed'));
      } finally {
        setIsBusy(false);
      }
    },
    [activeSub, isBusy, locale, t],
  );

  const sendTestNotification = useCallback(async () => {
    if (!activeSub || isBusy) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await window.fetch(withLocaleParam('./api/push/test', locale), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({endpoint: activeSub.endpoint}),
      });
      if (res.ok) {
        setFeedback(t('pushTestSent'));
        return;
      }
      if (res.status === 404 || res.status === 410) {
        await activeSub.unsubscribe().catch(() => {});
        setActiveSub(null);
        setState('off');
        setFeedback(t('pushSubscriptionExpired'));
        return;
      }
      setFeedback(t('pushTestFailed'));
    } catch {
      setFeedback(t('pushTestFailed'));
    } finally {
      setIsBusy(false);
    }
  }, [activeSub, isBusy, locale, t]);

  return {
    pushState: state,
    pushBusy: isBusy,
    pushFeedback: feedback,
    setPushEnabled,
    sendTestNotification,
  };
}
