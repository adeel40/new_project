# Keep the JavaScript bridge methods callable from the WebView.
-keepclassmembers class com.fruitking.game.GameBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
