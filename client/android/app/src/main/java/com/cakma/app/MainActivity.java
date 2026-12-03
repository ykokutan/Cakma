package com.cakma.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.PictureInPictureParams;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Rational;
import android.view.HapticFeedbackConstants;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

public class MainActivity extends BridgeActivity implements VoiceForegroundService.ActionListener {
    private static final int PERMISSION_REQUEST_CODE = 4201;
    private static final int MAX_SHARED_STREAM_BYTES = 8 * 1024 * 1024;
    private static final AtomicInteger CHAT_NOTIFICATION_SEQ = new AtomicInteger(2100);
    private volatile String lastRoomName = "Ses Odası";
    private volatile String lastUsername = "Çakma";
    private volatile boolean lastMuted = false;
    private volatile boolean lastDeafened = false;
    private volatile boolean activeStreamWatching = false;
    private volatile boolean autoPipEnabled = true;
    private volatile String pendingSharedPayloadJson = null;

    private boolean enterPipModeInternal() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                if (getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
                    PictureInPictureParams params = new PictureInPictureParams.Builder()
                        .setAspectRatio(new Rational(16, 9))
                        .build();
                    return enterPictureInPictureMode(params);
                }
            } catch (Throwable ignored) {}
        }
        return false;
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && activeStreamWatching
                && autoPipEnabled
                && !isInPictureInPictureMode()) {
            enterPipModeInternal();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        VoiceForegroundService.setActionListener(this);
        ensureChatNotificationChannel();
        requestVoicePermissionsIfNeeded();
        configureWebViewForWebRtc();
        handleIncomingShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingShareIntent(intent);
    }

    private void ensureChatNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                NotificationChannel channel = new NotificationChannel(
                        ChatNotificationReplyReceiver.CHAT_CHANNEL_ID,
                        "Sohbet Mesajları ve Hızlı Yanıt",
                        NotificationManager.IMPORTANCE_HIGH
                );
                nm.createNotificationChannel(channel);
            } catch (Throwable ignored) {
            }
        }
    }

    private String queryDisplayName(Uri uri, String fallbackName) {
        if (uri == null) return fallbackName;
        try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name.trim();
                }
            }
        } catch (Throwable ignored) {
        }
        return fallbackName;
    }

    private void handleIncomingShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action)) return;
        final String initialMimeType = intent.getType() != null ? intent.getType() : "text/plain";
        final String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        final Uri streamUri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class)
                : intent.getParcelableExtra(Intent.EXTRA_STREAM);

        if ((sharedText == null || sharedText.trim().isEmpty()) && streamUri == null) return;

        new Thread(() -> {
            try {
                String mimeType = initialMimeType;
                JSONObject json = new JSONObject();
                json.put("mimeType", mimeType);
                if (sharedText != null && !sharedText.trim().isEmpty()) {
                    json.put("text", sharedText.trim());
                }
                if (streamUri != null) {
                    ContentResolver resolver = getContentResolver();
                    String resolvedMime = resolver.getType(streamUri);
                    if (resolvedMime != null && !resolvedMime.isEmpty()) {
                        mimeType = resolvedMime;
                        json.put("mimeType", mimeType);
                    }
                    String fileName = queryDisplayName(streamUri, "paylasilan-dosya");
                    json.put("fileName", fileName);

                    try (InputStream is = resolver.openInputStream(streamUri);
                         ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                        if (is != null) {
                            byte[] buf = new byte[16384];
                            int total = 0;
                            int read;
                            boolean tooLarge = false;
                            while ((read = is.read(buf)) != -1) {
                                total += read;
                                if (total > MAX_SHARED_STREAM_BYTES) {
                                    tooLarge = true;
                                    break;
                                }
                                bos.write(buf, 0, read);
                            }
                            if (tooLarge) {
                                json.put("error", "Paylaşılan dosya 8 MB sınırını aşıyor.");
                            } else if (total > 0) {
                                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                                json.put("dataUrl", "data:" + mimeType + ";base64," + b64);
                                json.put("fileSize", total);
                            }
                        }
                    }
                }
                pendingSharedPayloadJson = json.toString();
                runOnUiThread(() -> {
                    try {
                        if (this.bridge != null && this.bridge.getWebView() != null) {
                            this.bridge.getWebView().evaluateJavascript(
                                    "window.dispatchEvent(new CustomEvent('cakma:android-share-received'));",
                                    null
                            );
                        }
                    } catch (Throwable ignored) {
                    }
                });
            } catch (Throwable ignored) {
            }
        }).start();
    }

    @Override
    public void onDestroy() {
        VoiceForegroundService.setActionListener(null);
        super.onDestroy();
    }

    @Override
    public void onVoiceNotificationAction(String action) {
        if (action == null) return;
        final String safeAction = action.replaceAll("[^a-zA-Z0-9_.-]", "");
        runOnUiThread(() -> {
            try {
                if (this.bridge == null || this.bridge.getWebView() == null) return;
                String js = "window.dispatchEvent(new CustomEvent('cakma:android-voice-action',{detail:'" + safeAction + "'}));";
                this.bridge.getWebView().evaluateJavascript(js, null);
            } catch (Throwable ignored) {
            }
        });
    }

    private void requestVoicePermissionsIfNeeded() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.BLUETOOTH_CONNECT);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    private void configureWebViewForWebRtc() {
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new CakmaAndroidBridge(), "CakmaAndroidBridge");
        webView.setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    try {
                        request.grant(request.getResources());
                    } catch (Throwable ignored) {
                    }
                });
            }
        });
    }

    private void pushVoiceStateToService() {
        Intent intent = new Intent(MainActivity.this, VoiceForegroundService.class);
        intent.putExtra(VoiceForegroundService.EXTRA_ROOM_NAME, lastRoomName);
        intent.putExtra(VoiceForegroundService.EXTRA_USERNAME, lastUsername);
        intent.putExtra(VoiceForegroundService.EXTRA_MUTED, lastMuted);
        intent.putExtra(VoiceForegroundService.EXTRA_DEAFENED, lastDeafened);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent);
        } else {
            startService(intent);
        }
    }

    private class CakmaAndroidBridge {
        @JavascriptInterface
        public void startVoiceService(String roomName, String username) {
            lastRoomName = (roomName != null && !roomName.isEmpty()) ? roomName : "Ses Odası";
            lastUsername = (username != null && !username.isEmpty()) ? username : "Çakma";
            pushVoiceStateToService();
        }

        @JavascriptInterface
        public void updateMuteState(boolean muted) {
            lastMuted = muted;
            pushVoiceStateToService();
        }

        @JavascriptInterface
        public void updateVoiceState(boolean muted, boolean deafened) {
            lastMuted = muted;
            lastDeafened = deafened;
            pushVoiceStateToService();
        }

        @JavascriptInterface
        public void stopVoiceService() {
            Intent intent = new Intent(MainActivity.this, VoiceForegroundService.class);
            intent.setAction("STOP");
            startService(intent);
        }

        @JavascriptInterface
        public void setStreamWatchState(boolean watching, boolean autoPip) {
            activeStreamWatching = watching;
            autoPipEnabled = autoPip;
        }

        @JavascriptInterface
        public boolean enterPipMode() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
            if (!getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false;
            runOnUiThread(MainActivity.this::enterPipModeInternal);
            return true;
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info != null && info.versionName != null ? info.versionName : "1.8.2";
            } catch (Throwable ignored) {
                return "1.9.1";
            }
        }

        @JavascriptInterface
        public String consumePendingSharedPayload() {
            String current = pendingSharedPayloadJson;
            pendingSharedPayloadJson = null;
            return current != null ? current : "";
        }

        @JavascriptInterface
        public void showChatReplyNotification(
                String title,
                String body,
                String targetType,
                String targetId,
                String serverId,
                String serverHost,
                String sessionToken,
                boolean allowQuickReply
        ) {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                ensureChatNotificationChannel();

                int notificationId = CHAT_NOTIFICATION_SEQ.incrementAndGet();
                Intent openIntent = new Intent(MainActivity.this, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent openPi = PendingIntent.getActivity(
                        MainActivity.this,
                        notificationId,
                        openIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );

                NotificationCompat.Builder builder = new NotificationCompat.Builder(
                        MainActivity.this,
                        ChatNotificationReplyReceiver.CHAT_CHANNEL_ID
                )
                        .setSmallIcon(android.R.drawable.stat_notify_chat)
                        .setContentTitle(title != null && !title.isEmpty() ? title : "Yeni Mesaj")
                        .setContentText(body != null && !body.isEmpty() ? body : "Yeni bir mesaj alındı")
                        .setAutoCancel(true)
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setContentIntent(openPi);

                if (allowQuickReply
                        && serverHost != null && !serverHost.isEmpty()
                        && sessionToken != null && !sessionToken.isEmpty()
                        && targetId != null && !targetId.isEmpty()) {
                    RemoteInput remoteInput = new RemoteInput.Builder(ChatNotificationReplyReceiver.KEY_TEXT_REPLY)
                            .setLabel("Hızlı yanıt yaz...")
                            .build();

                    Intent replyIntent = new Intent(MainActivity.this, ChatNotificationReplyReceiver.class);
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_SERVER_HOST, serverHost);
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_SESSION_TOKEN, sessionToken);
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_TARGET_TYPE, targetType != null ? targetType : "channel");
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_TARGET_ID, targetId);
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_SERVER_ID, serverId != null ? serverId : "");
                    replyIntent.putExtra(ChatNotificationReplyReceiver.EXTRA_NOTIFICATION_ID, notificationId);

                    int replyFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        replyFlags |= PendingIntent.FLAG_MUTABLE;
                    }
                    PendingIntent replyPendingIntent = PendingIntent.getBroadcast(
                            MainActivity.this,
                            notificationId + 10000,
                            replyIntent,
                            replyFlags
                    );

                    NotificationCompat.Action replyAction = new NotificationCompat.Action.Builder(
                            android.R.drawable.ic_menu_send,
                            "Yanıtla",
                            replyPendingIntent
                    )
                            .addRemoteInput(remoteInput)
                            .setAllowGeneratedReplies(true)
                            .build();

                    builder.addAction(replyAction);
                }

                nm.notify(notificationId, builder.build());
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void triggerHaptic(String style) {
            runOnUiThread(() -> {
                try {
                    if (MainActivity.this.bridge == null || MainActivity.this.bridge.getWebView() == null) return;
                    int feedback = "heavy".equals(style)
                            ? HapticFeedbackConstants.LONG_PRESS
                            : HapticFeedbackConstants.VIRTUAL_KEY;
                    MainActivity.this.bridge.getWebView().performHapticFeedback(feedback);
                } catch (Throwable ignored) {
                }
            });
        }
    }
}
