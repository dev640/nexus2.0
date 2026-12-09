package com.nexus.backend.security;

import java.util.regex.Pattern;

/** Only reviewed read routes belong to support preview. New endpoints default to denied. */
public final class SupportPreviewScope {
    public static final String HEADER = "X-Support-Preview";
    private static final Pattern READS = Pattern.compile(
        "/api/(?:users(?:/me|/[0-9]+/avatar)?|projects(?:/[0-9]+)?|tasks(?:/[0-9]+)?"
        + "|sprints(?:/[0-9]+)?|wiki(?:/[0-9]+)?|whiteboard/notes|analytics/overview"
        + "|messages(?:/sent|/unread-count)?|notifications(?:/unread-count)?"
        + "|chat/(?:channels(?:/discover|/[0-9]+/messages)?|unread|search|presence)"
        + "|ai/conversations(?:/[0-9]+)?)");

    private SupportPreviewScope() {}

    public static boolean allows(String method, String path) {
        return "GET".equals(method) && READS.matcher(path).matches();
    }
}
