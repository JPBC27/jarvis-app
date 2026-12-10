package pe.jpbc.jarvis;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Recibe la alarma de cada ~30 min y el arranque del celular.
 * Lee el contador de pasos y guarda la muestra. Tras reiniciar, vuelve a programar la alarma.
 */
public class StepAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        final Context ctx = context.getApplicationContext();
        final String accion = intent == null ? "" : String.valueOf(intent.getAction());
        final boolean arranque = Intent.ACTION_BOOT_COMPLETED.equals(accion)
            || "android.intent.action.QUICKBOOT_POWERON".equals(accion);

        if (arranque) {
            if (!StepSampler.activo(ctx)) return;
            StepSampler.programar(ctx);
        } else if (!StepSampler.ACCION.equals(accion)) {
            return;
        }

        final PendingResult pendiente = goAsync();
        StepSampler.leer(ctx, new StepSampler.Listo() {
            @Override public void fin(long total, boolean ok) {
                if (ok) StepSampler.guardar(ctx, total, arranque ? "arranque" : "alarma");
                pendiente.finish();
            }
        });
    }
}
