package com.mesafy.repartidor;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.mesafy.repartidor.biometric.NativeBiometricPlugin;
import com.mesafy.repartidor.location.BackgroundLocationPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackgroundLocationPlugin.class);
        registerPlugin(NativeBiometricPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
