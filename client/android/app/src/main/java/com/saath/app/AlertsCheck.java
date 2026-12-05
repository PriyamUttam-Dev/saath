package com.saath.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Tells the page whether this build has Firebase (google-services.json). Without it,
// turning on alerts would crash the app, so the page asks first.
@CapacitorPlugin(name = "AlertsCheck")
public class AlertsCheck extends Plugin {

    @PluginMethod
    public void ready(PluginCall call) {
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject result = new JSObject();
        result.put("ready", id != 0);
        call.resolve(result);
    }
}
