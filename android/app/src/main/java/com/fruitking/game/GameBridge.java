package com.fruitking.game;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;

/** Methods callable from JavaScript as window.AndroidBridge.*. Inputs from JS are treated as untrusted. */
public class GameBridge {
    private final MainActivity act;

    GameBridge(MainActivity act) {
        this.act = act;
    }

    static String safeId(String s) {
        if (s == null) return "";
        String r = s.replaceAll("[^A-Za-z0-9_]", "");
        return r.length() > 40 ? r.substring(0, 40) : r;
    }

    @JavascriptInterface
    public boolean isNative() {
        return true;
    }

    @JavascriptInterface
    public void showRewarded(String id) {
        final String cb = safeId(id);
        act.runOnUiThread(() -> act.ads.showRewarded(cb));
    }

    @JavascriptInterface
    public boolean isRewardedReady() {
        return act.ads != null && act.ads.isRewardedReady();
    }

    @JavascriptInterface
    public void showInterstitial() {
        act.runOnUiThread(() -> act.ads.showInterstitial());
    }

    @JavascriptInterface
    public void setBanner(boolean visible) {
        act.runOnUiThread(() -> act.ads.setBanner(visible));
    }

    @JavascriptInterface
    public void purchase(String sku) {
        final String id = safeId(sku);
        act.runOnUiThread(() -> act.billing.purchase(id));
    }

    @JavascriptInterface
    public void restorePurchases() {
        act.runOnUiThread(() -> act.billing.restore());
    }

    @JavascriptInterface
    public void vibrate(int ms) {
        int d = Math.max(1, Math.min(ms, 400));
        Vibrator v = (Vibrator) act.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(d);
    }

    @JavascriptInterface
    public void share(String text) {
        String t = text == null ? "" : text.substring(0, Math.min(text.length(), 300));
        act.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, t + "\nhttps://play.google.com/store/apps/details?id=" + act.getPackageName());
            try {
                act.startActivity(Intent.createChooser(i, "Share Fruit King"));
            } catch (Exception ignored) {
            }
        });
    }

    @JavascriptInterface
    public void rateApp() {
        act.runOnUiThread(() -> act.openExternal("market://details?id=" + act.getPackageName()));
    }
}
