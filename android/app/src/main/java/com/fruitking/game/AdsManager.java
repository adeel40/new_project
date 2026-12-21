package com.fruitking.game;

import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.concurrent.atomic.AtomicBoolean;

/** AdMob rewarded, interstitial and banner ads, gated behind the UMP consent flow (GDPR). */
public class AdsManager {
    private final MainActivity act;
    private final FrameLayout root;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean started = new AtomicBoolean(false);
    private RewardedAd rewarded;
    private InterstitialAd interstitial;
    private AdView banner;
    private boolean loadingRewarded, loadingInterstitial, wantBanner;

    AdsManager(MainActivity act, FrameLayout root) {
        this.act = act;
        this.root = root;
        ConsentInformation ci = UserMessagingPlatform.getConsentInformation(act);
        ci.requestConsentInfoUpdate(act, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(act, err -> {
                    if (ci.canRequestAds()) start();
                }),
                err -> start());
        if (ci.canRequestAds()) start();
    }

    private void start() {
        if (started.getAndSet(true)) return;
        MobileAds.initialize(act, status -> {
            loadRewarded();
            loadInterstitial();
            createBanner();
        });
    }

    boolean isRewardedReady() {
        return rewarded != null;
    }

    private void loadRewarded() {
        if (loadingRewarded || rewarded != null) return;
        loadingRewarded = true;
        RewardedAd.load(act, act.getString(R.string.admob_rewarded), new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd ad) {
                loadingRewarded = false;
                rewarded = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError e) {
                loadingRewarded = false;
                rewarded = null;
                handler.postDelayed(AdsManager.this::loadRewarded, 30_000);
            }
        });
    }

    private void loadInterstitial() {
        if (loadingInterstitial || interstitial != null) return;
        loadingInterstitial = true;
        InterstitialAd.load(act, act.getString(R.string.admob_interstitial), new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull InterstitialAd ad) {
                loadingInterstitial = false;
                interstitial = ad;
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError e) {
                loadingInterstitial = false;
                interstitial = null;
                handler.postDelayed(AdsManager.this::loadInterstitial, 60_000);
            }
        });
    }

    private void reward(String id, boolean ok) {
        act.callJs("window.onNativeReward&&window.onNativeReward('" + id + "'," + ok + ")");
    }

    void showRewarded(final String id) {
        if (rewarded == null) {
            reward(id, false);
            loadRewarded();
            return;
        }
        final boolean[] earned = {false};
        RewardedAd ad = rewarded;
        rewarded = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                reward(id, earned[0]);
                act.hideSystemUi();
                loadRewarded();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError e) {
                reward(id, false);
                loadRewarded();
            }
        });
        ad.show(act, item -> earned[0] = true);
    }

    void showInterstitial() {
        if (interstitial == null) {
            loadInterstitial();
            return;
        }
        InterstitialAd ad = interstitial;
        interstitial = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                act.hideSystemUi();
                act.callJs("window.onNativeInterstitialClosed&&window.onNativeInterstitialClosed()");
                loadInterstitial();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError e) {
                loadInterstitial();
            }
        });
        ad.show(act);
    }

    private void createBanner() {
        DisplayMetrics dm = act.getResources().getDisplayMetrics();
        int widthDp = (int) (dm.widthPixels / dm.density);
        banner = new AdView(act);
        banner.setAdUnitId(act.getString(R.string.admob_banner));
        banner.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(act, widthDp));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        root.addView(banner, lp);
        banner.setVisibility(wantBanner ? View.VISIBLE : View.GONE);
        banner.loadAd(new AdRequest.Builder().build());
    }

    void setBanner(boolean visible) {
        wantBanner = visible;
        if (banner != null) banner.setVisibility(visible ? View.VISIBLE : View.GONE);
    }

    void destroy() {
        handler.removeCallbacksAndMessages(null);
        if (banner != null) banner.destroy();
    }
}
