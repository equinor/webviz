import React from "react";

import { onlineManager } from "@tanstack/react-query";

import { toastManager } from "@framework/toastManager";

// Short connection drops, e.g. switching networks, aren't announced
const OFFLINE_NOTICE_DELAY_MS = 5000;
const BACK_ONLINE_NOTICE_TIMEOUT_MS = 3000;

/**
 * Shows a toast while the app is offline. Uses TanStack Query's online state, which is what pauses requests while
 * offline, so the notice and the paused requests always agree.
 */
export function OfflineNotifier(): React.ReactNode {
    React.useEffect(function notifyWhileOffline() {
        let noticeTimer: ReturnType<typeof setTimeout> | null = null;
        let offlineToastId: string | null = null;

        function showOfflineNotice() {
            noticeTimer = null;
            offlineToastId = toastManager.add({
                title: "You are offline. Data will load automatically when the connection is back.",
                type: "warning",
                timeout: 0,
            });
        }

        function handleOnlineChange(isOnline: boolean) {
            if (!isOnline) {
                if (noticeTimer === null && offlineToastId === null) {
                    noticeTimer = setTimeout(showOfflineNotice, OFFLINE_NOTICE_DELAY_MS);
                }
                return;
            }

            if (noticeTimer !== null) {
                clearTimeout(noticeTimer);
                noticeTimer = null;
            }
            if (offlineToastId !== null) {
                toastManager.update(offlineToastId, {
                    title: "Back online",
                    type: "success",
                    timeout: BACK_ONLINE_NOTICE_TIMEOUT_MS,
                });
                offlineToastId = null;
            }
        }

        handleOnlineChange(onlineManager.isOnline());
        const unsubscribe = onlineManager.subscribe(handleOnlineChange);

        return function stopNotifying() {
            unsubscribe();
            if (noticeTimer !== null) {
                clearTimeout(noticeTimer);
            }
            if (offlineToastId !== null) {
                toastManager.close(offlineToastId);
            }
        };
    }, []);

    return null;
}
