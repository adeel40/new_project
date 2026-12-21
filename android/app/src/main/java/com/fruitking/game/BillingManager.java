package com.fruitking.game;

import androidx.annotation.NonNull;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing for the in-game store. Product IDs must be created in Play Console
 * (Monetize > In-app products) with exactly these IDs.
 * Note: purchases are verified on-device only. Add server-side verification before scaling.
 */
public class BillingManager implements PurchasesUpdatedListener {
    static final List<String> CONSUMABLE = Arrays.asList("coins_small", "coins_medium", "coins_large", "gems_small", "gems_large");
    static final List<String> NON_CONSUMABLE = Arrays.asList("remove_ads", "starter_pack", "vip_king");

    private final MainActivity act;
    private final BillingClient client;
    private final Map<String, ProductDetails> details = new HashMap<>();
    private boolean ready;

    BillingManager(MainActivity act) {
        this.act = act;
        client = BillingClient.newBuilder(act)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build();
        connect();
    }

    private void connect() {
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    ready = true;
                    queryProducts();
                    restore();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                ready = false;
            }
        });
    }

    private void queryProducts() {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        List<String> all = new ArrayList<>(CONSUMABLE);
        all.addAll(NON_CONSUMABLE);
        for (String id : all) {
            list.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        }
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (r, res) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || res == null) return;
            JSONObject prices = new JSONObject();
            for (ProductDetails pd : res) {
                details.put(pd.getProductId(), pd);
                ProductDetails.OneTimePurchaseOfferDetails o = pd.getOneTimePurchaseOfferDetails();
                try {
                    if (o != null) prices.put(pd.getProductId(), o.getFormattedPrice());
                } catch (Exception ignored) {
                }
            }
            act.callJs("window.onNativePrices&&window.onNativePrices(" + JSONObject.quote(prices.toString()) + ")");
        });
    }

    void purchase(String sku) {
        ProductDetails pd = details.get(sku);
        if (!ready || pd == null) {
            notifyJs(sku, false, "unavailable");
            if (!ready) connect();
            return;
        }
        BillingFlowParams p = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Arrays.asList(
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd).build()))
                .build();
        client.launchBillingFlow(act, p);
    }

    void restore() {
        if (!ready) return;
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (r, purchases) -> {
                    if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        for (Purchase p : purchases) handle(p, true);
                    }
                });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult r, List<Purchase> purchases) {
        if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) handle(p, false);
        } else if (r.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
            notifyJs("", false, "cancelled");
        } else {
            notifyJs("", false, "error");
        }
    }

    private void handle(Purchase p, boolean restored) {
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) return;
        for (String sku : p.getProducts()) {
            if (CONSUMABLE.contains(sku)) {
                client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), (res, token) -> {
                    if (res.getResponseCode() == BillingClient.BillingResponseCode.OK) notifyJs(sku, true, "consumed");
                });
            } else if (!p.isAcknowledged()) {
                client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), res -> {
                    if (res.getResponseCode() == BillingClient.BillingResponseCode.OK) notifyJs(sku, true, "new");
                });
            } else {
                notifyJs(sku, true, restored ? "restored" : "new");
            }
        }
    }

    private void notifyJs(String sku, boolean ok, String reason) {
        act.callJs("window.onNativePurchase&&window.onNativePurchase('" + GameBridge.safeId(sku) + "'," + ok + ",'" + GameBridge.safeId(reason) + "')");
    }

    void destroy() {
        client.endConnection();
    }
}
