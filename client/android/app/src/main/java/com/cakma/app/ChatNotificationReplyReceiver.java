package com.cakma.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class ChatNotificationReplyReceiver extends BroadcastReceiver {
    public static final String KEY_TEXT_REPLY = "key_text_reply";
    public static final String EXTRA_SERVER_HOST = "serverHost";
    public static final String EXTRA_SESSION_TOKEN = "sessionToken";
    public static final String EXTRA_TARGET_TYPE = "targetType";
    public static final String EXTRA_TARGET_ID = "targetId";
    public static final String EXTRA_SERVER_ID = "serverId";
    public static final String EXTRA_NOTIFICATION_ID = "notificationId";
    public static final String CHAT_CHANNEL_ID = "cakma_chat_messages";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        Bundle remoteInput = RemoteInput.getResultsFromIntent(intent);
        if (remoteInput == null) return;

        CharSequence replySeq = remoteInput.getCharSequence(KEY_TEXT_REPLY);
        String replyText = replySeq != null ? replySeq.toString().trim() : "";
        if (replyText.isEmpty()) return;

        String serverHost = intent.getStringExtra(EXTRA_SERVER_HOST);
        String sessionToken = intent.getStringExtra(EXTRA_SESSION_TOKEN);
        String targetType = intent.getStringExtra(EXTRA_TARGET_TYPE);
        String targetId = intent.getStringExtra(EXTRA_TARGET_ID);
        String serverId = intent.getStringExtra(EXTRA_SERVER_ID);
        int notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, 2001);

        if (serverHost == null || serverHost.isEmpty()
                || sessionToken == null || sessionToken.isEmpty()
                || targetId == null || targetId.isEmpty()) {
            return;
        }

        final PendingResult pendingResult = goAsync();
        new Thread(() -> {
            boolean sent = false;
            try {
                String cleanHost = serverHost.trim().replaceAll("/+$", "");
                if (!cleanHost.startsWith("http://") && !cleanHost.startsWith("https://")) {
                    String lower = cleanHost.toLowerCase();
                    boolean isLocalOrIp = lower.startsWith("localhost")
                            || lower.startsWith("127.0.0.1")
                            || lower.matches("^\\d{1,3}(\\.\\d{1,3}){3}(:\\d+)?$");
                    cleanHost = (isLocalOrIp ? "http://" : "https://") + cleanHost;
                }
                URL url = new URL(cleanHost + "/api/chat/quick-reply");
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("Authorization", "Bearer " + sessionToken);

                JSONObject body = new JSONObject();
                body.put("targetType", targetType != null ? targetType : "channel");
                body.put("targetId", targetId);
                body.put("channelId", targetId);
                if (serverId != null && !serverId.isEmpty()) {
                    body.put("serverId", serverId);
                }
                body.put("content", replyText);

                byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload);
                }
                int status = conn.getResponseCode();
                sent = status >= 200 && status < 300;
                conn.disconnect();
            } catch (Throwable err) {
                Log.w("CakmaReply", "Quick reply failed", err);
            }

            try {
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    NotificationCompat.Builder feedback = new NotificationCompat.Builder(context, CHAT_CHANNEL_ID)
                            .setSmallIcon(android.R.drawable.stat_notify_chat)
                            .setContentTitle(sent ? "Yanıt gönderildi" : "Yanıt gönderilemedi")
                            .setContentText(sent ? replyText : "Lütfen uygulamayı açarak tekrar deneyin.")
                            .setAutoCancel(true);
                    nm.notify(notificationId, feedback.build());
                    if (sent) {
                        nm.cancel(notificationId);
                    }
                }
            } catch (Throwable ignored) {
            } finally {
                pendingResult.finish();
            }
        }).start();
    }
}
