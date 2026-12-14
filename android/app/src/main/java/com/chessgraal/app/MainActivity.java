package com.chessgraal.app;

import android.os.Bundle;
import android.os.SystemClock;
import android.widget.Toast;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Délai pendant lequel un second appui sur Retour quitte l'application. */
    private static final long EXIT_WINDOW_MS = 2000;
    private long lastBackAt = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Under 360 dp, index.html lays the app out at 360 px: a WebView ignores a viewport width by default.
        if (getResources().getConfiguration().smallestScreenWidthDp < 360) {
            bridge.getWebView().getSettings().setUseWideViewPort(true);
        }
        // Enregistré après celui de Capacitor, donc prioritaire : l'historique de la page (onglets, Bilan) reste remonté
        // comme avant ; seul le dernier Retour, qui quittait l'application d'un coup, demande une confirmation.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null && bridge.getWebView().canGoBack()) {
                    bridge.getWebView().goBack();
                    return;
                }
                long now = SystemClock.elapsedRealtime();
                if (lastBackAt != 0 && now - lastBackAt <= EXIT_WINDOW_MS) {
                    finish();
                    return;
                }
                lastBackAt = now;
                Toast.makeText(MainActivity.this, "Appuyer encore pour quitter", Toast.LENGTH_SHORT).show();
            }
        });
    }
}
