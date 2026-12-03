package com.cardparty.game;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
public class MainActivity extends Activity {
    private WebView w;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        WebView v = new WebView(this);
        w = v;
        v.setBackgroundColor(0xff138570);
        WebSettings s = v.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        v.addJavascriptInterface(this, "Android");
        v.loadUrl("file:///android_asset/index.html");
        setContentView(v);
        getWindow().addFlags(0x80);
    }
    @Override public void onBackPressed() { w.evaluateJavascript("window.onAndroidBack&&window.onAndroidBack()", null); }
    @Override protected void onPause() { super.onPause(); w.onPause(); }
    @Override protected void onResume() { super.onResume(); w.onResume(); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); getWindow().getDecorView().setSystemUiVisibility(0x1706); }
    @JavascriptInterface public void exit() { finish(); }
}
