package app.beatpath.learn;

import android.media.AudioManager;
import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Le son est au cœur de l'app : on autorise Web Audio sans attendre un geste « média »
        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        // Les boutons de volume du téléphone règlent le volume « Multimédia »
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
    }
}
