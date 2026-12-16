import React from "react";

import { resolveClassNames } from "@lib/utils/resolveClassNames";
import { ContentMessage, ContentMessageType } from "@modules/_shared/components/ContentMessage/contentMessage";

export type ContentMessageWrapperProps = {
    /** Content to render when no message is set. Made inert while blocking. */
    children: React.ReactNode;
    /** Replaces children with an error message. Highest priority. */
    errorMessage?: string;
    /** Replaces children with an "action required" message. */
    actionRequiredMessage?: string;
    /** Replaces children with a warning message. */
    warningMessage?: string;
    /** Replaces children with an info message. Lowest priority. */
    infoMessage?: string;
    /** When true, an overlay is placed over the children and user interaction with them is blocked. */
    blocking?: boolean;
    /** Additional CSS class names applied to the root element. */
    className?: string;
};

function getActiveMessage(props: ContentMessageWrapperProps): { type: ContentMessageType; text: string } | null {
    if (props.errorMessage) {
        return { type: ContentMessageType.ERROR, text: props.errorMessage };
    }
    if (props.actionRequiredMessage) {
        return { type: ContentMessageType.ACTION_REQUIRED, text: props.actionRequiredMessage };
    }
    if (props.warningMessage) {
        return { type: ContentMessageType.WARNING, text: props.warningMessage };
    }
    if (props.infoMessage) {
        return { type: ContentMessageType.INFO, text: props.infoMessage };
    }
    return null;
}

/**
 * Renders a single message (error > action required > warning > info) instead of its children when a message
 * is set. Otherwise renders the children, optionally covered by a blocking overlay.
 */
export function ContentMessageWrapper(props: ContentMessageWrapperProps): React.ReactNode {
    const message = getActiveMessage(props);
    const isBlocking = Boolean(props.blocking);

    return (
        <div className={resolveClassNames("relative h-full w-full", props.className)}>
            {message ? (
                <ContentMessage type={message.type}>{message.text}</ContentMessage>
            ) : (
                <>
                    {isBlocking && (
                        <div
                            role="status"
                            aria-label="Content is blocked"
                            className="z-overlay bg-surface/80 absolute inset-0 flex cursor-not-allowed items-center justify-center backdrop-blur-xs"
                        />
                    )}
                    <div
                        className="contents"
                        ref={(el) => {
                            if (el) el.inert = isBlocking;
                        }}
                    >
                        {props.children}
                    </div>
                </>
            )}
        </div>
    );
}
