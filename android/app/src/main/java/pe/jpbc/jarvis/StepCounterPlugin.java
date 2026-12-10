package pe.jpbc.jarvis;

import android.Manifest;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Lee el contador de pasos de hardware (TYPE_STEP_COUNTER).
 * El valor es el total de pasos desde el último reinicio del celular; el
 * conteo lo hace el chip aunque la app esté cerrada. La app calcula los
 * pasos del día con la diferencia entre lecturas.
 */
@CapacitorPlugin(
    name = "StepCounter",
    permissions = {
        @Permission(strings = { Manifest.permission.ACTIVITY_RECOGNITION }, alias = "activity")
    }
)
public class StepCounterPlugin extends Plugin {

    private static final long TIMEOUT_MS = 6000;

    private boolean needsRuntimePermission() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    private Sensor getSensor() {
        SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        return sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", getSensor() != null);
        ret.put("permission", needsRuntimePermission()
            ? getPermissionState("activity").toString().toLowerCase()
            : "granted");
        call.resolve(ret);
    }

    @PluginMethod
    public void requestActivityPermission(PluginCall call) {
        if (!needsRuntimePermission() || getPermissionState("activity") == PermissionState.GRANTED) {
            JSObject ret = new JSObject();
            ret.put("permission", "granted");
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("activity", call, "permissionCallback");
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("permission", getPermissionState("activity").toString().toLowerCase());
        call.resolve(ret);
    }

    @PluginMethod
    public void read(PluginCall call) {
        if (needsRuntimePermission() && getPermissionState("activity") != PermissionState.GRANTED) {
            call.reject("Falta el permiso de actividad física", "NO_PERMISSION");
            return;
        }
        final SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        final Sensor sensor = getSensor();
        if (sm == null || sensor == null) {
            call.reject("Este celular no tiene sensor de pasos", "NO_SENSOR");
            return;
        }

        final Handler handler = new Handler(Looper.getMainLooper());
        final boolean[] done = { false };

        final SensorEventListener listener = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent event) {
                if (done[0]) return;
                done[0] = true;
                sm.unregisterListener(this);
                // Cada lectura de la app también queda como muestra para el cálculo diario.
                StepSampler.guardar(getContext().getApplicationContext(), (long) event.values[0], "app");
                JSObject ret = new JSObject();
                ret.put("steps", (long) event.values[0]);
                // Momento del arranque del celular, para detectar reinicios.
                ret.put("bootTime", System.currentTimeMillis() - SystemClock.elapsedRealtime());
                ret.put("ts", System.currentTimeMillis());
                call.resolve(ret);
            }

            @Override
            public void onAccuracyChanged(Sensor s, int accuracy) {}
        };

        sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL);

        handler.postDelayed(() -> {
            if (done[0]) return;
            done[0] = true;
            sm.unregisterListener(listener);
            call.reject("El sensor no respondió a tiempo", "TIMEOUT");
        }, TIMEOUT_MS);
    }

    /** Activa las lecturas automáticas cada ~30 min (sobreviven a reinicios). */
    @PluginMethod
    public void startSampling(PluginCall call) {
        if (needsRuntimePermission() && getPermissionState("activity") != PermissionState.GRANTED) {
            call.reject("Falta el permiso de actividad física", "NO_PERMISSION");
            return;
        }
        if (getSensor() == null) {
            call.reject("Este celular no tiene sensor de pasos", "NO_SENSOR");
            return;
        }
        final android.content.Context ctx = getContext().getApplicationContext();
        StepSampler.programar(ctx);
        StepSampler.leer(ctx, new StepSampler.Listo() {
            @Override public void fin(long total, boolean ok) {
                if (ok) StepSampler.guardar(ctx, total, "inicio");
                JSObject ret = new JSObject();
                ret.put("activo", true);
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void stopSampling(PluginCall call) {
        StepSampler.detener(getContext().getApplicationContext());
        JSObject ret = new JSObject();
        ret.put("activo", false);
        call.resolve(ret);
    }

    /** Devuelve el historial de muestras guardadas: [{ts, total, boot, origen}]. */
    @PluginMethod
    public void getSamples(PluginCall call) {
        final android.content.Context ctx = getContext().getApplicationContext();
        JSObject ret = new JSObject();
        try {
            ret.put("muestras", new JSArray(StepSampler.muestras(ctx)));
        } catch (Exception e) {
            ret.put("muestras", new JSArray());
        }
        ret.put("activo", StepSampler.activo(ctx));
        call.resolve(ret);
    }
}
