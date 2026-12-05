package com.saath.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlertsCheck.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
