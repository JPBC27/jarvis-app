package pe.jpbc.jarvis;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Guarda lecturas del contador de pasos de hardware en SharedPreferences,
 * cada ~30 minutos (alarma inexacta, no despierta de más al celular) y al reiniciar.
 * Con esas lecturas la app calcula los pasos de cada día aunque no se haya abierto.
 */
public final class StepSampler {

    static final String PREFS = "jarvis_pasos";
    static final String KEY_MUESTRAS = "muestras";
    static final String KEY_ACTIVO = "activo";
    static final String ACCION = "pe.jpbc.jarvis.MUESTRA_PASOS";
    private static final int MAX_MUESTRAS = 1500; // ~30 días a una muestra cada 30 min
    private static final long TIMEOUT_MS = 6000;

    public interface Listo { void fin(long total, boolean ok); }

    private StepSampler() {}

    static boolean haySensor(Context ctx) {
        SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    /** Lee el contador una vez (asíncrono). Llama a listo.fin(total, ok) en el hilo principal. */
    static void leer(Context ctx, final Listo listo) {
        final SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        final Sensor sensor = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (sensor == null) { listo.fin(-1, false); return; }
        final Handler h = new Handler(Looper.getMainLooper());
        final boolean[] hecho = { false };
        final SensorEventListener l = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent e) {
                if (hecho[0]) return;
                hecho[0] = true;
                sm.unregisterListener(this);
                listo.fin((long) e.values[0], true);
            }
            @Override public void onAccuracyChanged(Sensor s, int a) {}
        };
        try {
            sm.registerListener(l, sensor, SensorManager.SENSOR_DELAY_NORMAL);
        } catch (SecurityException se) {
            listo.fin(-1, false);
            return;
        }
        h.postDelayed(new Runnable() {
            @Override public void run() {
                if (hecho[0]) return;
                hecho[0] = true;
                sm.unregisterListener(l);
                listo.fin(-1, false);
            }
        }, TIMEOUT_MS);
    }

    static long bootTime() {
        return System.currentTimeMillis() - SystemClock.elapsedRealtime();
    }

    /** Agrega una muestra {ts, total, boot, origen} y recorta el historial. */
    static synchronized void guardar(Context ctx, long total, String origen) {
        if (total < 0) return;
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(p.getString(KEY_MUESTRAS, "[]"));
            JSONObject o = new JSONObject();
            o.put("ts", System.currentTimeMillis());
            o.put("total", total);
            o.put("boot", bootTime());
            o.put("origen", origen);
            arr.put(o);
            JSONArray salida = arr;
            if (arr.length() > MAX_MUESTRAS) {
                salida = new JSONArray();
                for (int i = arr.length() - MAX_MUESTRAS; i < arr.length(); i++) salida.put(arr.get(i));
            }
            p.edit().putString(KEY_MUESTRAS, salida.toString()).apply();
        } catch (Exception e) {
            p.edit().putString(KEY_MUESTRAS, "[]").apply();
        }
    }

    static String muestras(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_MUESTRAS, "[]");
    }

    static boolean activo(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ACTIVO, false);
    }

    private static PendingIntent intento(Context ctx) {
        Intent i = new Intent(ctx, StepAlarmReceiver.class);
        i.setAction(ACCION);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, 4711, i, flags);
    }

    /** Programa la alarma repetitiva (inexacta: Android la agrupa para ahorrar batería). */
    static void programar(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.setInexactRepeating(AlarmManager.RTC_WAKEUP,
            System.currentTimeMillis() + AlarmManager.INTERVAL_HALF_HOUR,
            AlarmManager.INTERVAL_HALF_HOUR, intento(ctx));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_ACTIVO, true).apply();
    }

    static void detener(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(intento(ctx));
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_ACTIVO, false).apply();
    }
}
