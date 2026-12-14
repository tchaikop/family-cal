package com.tchaikop.familycal;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) { this.bridge.getWebView().getSettings().setTextZoom(100); }
        EdgeToEdge.enable(this);
    }
}
