package io.github.martiroca99.neuenxifres;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/** «Tria el teu racó»: el lloc que mostra el giny. Surt en posar el giny (Android 11 o menys) i en mantenir-lo premut. */
public class GinyTriaActivity extends Activity {
    private static final int FONS = 0xFF08162E, TEXT = 0xFFFFFFFF, SUAU = 0xFFB8C9E3, SECCIO = 0xFF9CC8FF;
    private int ginyId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private String actual;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setResult(RESULT_CANCELED);
        Bundle e = getIntent().getExtras();
        if (e != null) { ginyId = e.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID); }
        if (ginyId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }
        actual = GinyNeu.lloc(this, ginyId);

        getWindow().setBackgroundDrawable(new ColorDrawable(FONS));
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(FONS);
            getWindow().setNavigationBarColor(FONS);
        }
        ScrollView sv = new ScrollView(this);
        sv.setClipToPadding(false);
        LinearLayout ll = new LinearLayout(this);
        ll.setOrientation(LinearLayout.VERTICAL);
        ll.setPadding(dp(8), dp(20), dp(8), dp(24));
        sv.addView(ll);

        TextView t = text(getString(R.string.giny_tria_titol), 24, TEXT, true);
        t.setPadding(dp(12), dp(8), dp(12), dp(6));
        ll.addView(t);
        TextView x = text(getString(R.string.giny_tria_text), 14, SUAU, false);
        x.setPadding(dp(12), 0, dp(12), dp(10));
        x.setLineSpacing(0, 1.15f);
        ll.addView(x);

        seccio(ll, getString(R.string.giny_sec_tot));
        fila(ll, GinyDades.TOT, getString(R.string.giny_pirineu), getString(R.string.giny_tot_sub));
        seccio(ll, getString(R.string.giny_sec_zones));
        nota(ll, getString(R.string.giny_zona_sub));
        for (String[] z : GinyLlocs.ZONES) { fila(ll, "zona:" + z[0], z[0], null); }
        seccio(ll, getString(R.string.giny_sec_cims));
        llista(ll, GinyLlocs.llista(this, "cims"));
        seccio(ll, getString(R.string.giny_sec_estacions));
        llista(ll, GinyLlocs.llista(this, "estacions"));

        // Pantalla de cantó a cantó (Android 15): el contingut no va sota les barres del sistema
        sv.setOnApplyWindowInsetsListener((v, in) -> {
            int dalt, baix;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets s = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                dalt = s.top; baix = s.bottom;
                v.setPadding(s.left, 0, s.right, 0);
            } else {
                dalt = in.getSystemWindowInsetTop(); baix = in.getSystemWindowInsetBottom();
            }
            ll.setPadding(dp(8), dp(20) + dalt, dp(8), dp(24) + baix);
            return in;
        });
        setContentView(sv);
        // Si el lloc triat és avall de la llista, s'hi va directament
        sv.post(() -> { if (triada != null && triada.getTop() > sv.getHeight() * 0.7) { sv.scrollTo(0, Math.max(0, triada.getTop() - sv.getHeight() / 3)); } });
    }

    private View triada;

    private void nota(LinearLayout ll, String s) {
        TextView n = text(s, 13, SUAU, false);
        n.setPadding(dp(12), 0, dp(12), dp(4));
        ll.addView(n);
    }

    private void llista(LinearLayout ll, List<GinyLlocs.Lloc> ls) {
        for (GinyLlocs.Lloc l : ls) { fila(ll, l.clau, l.nom, l.detall); }
    }

    private void seccio(LinearLayout ll, String nom) {
        TextView s = text(nom, 13, SECCIO, true);
        s.setLetterSpacing(0.06f);
        s.setPadding(dp(12), dp(22), dp(12), dp(6));
        ll.addView(s);
    }

    private void fila(LinearLayout ll, String clau, String nom, String sub) {
        boolean triat = clau.equals(actual);
        LinearLayout f = new LinearLayout(this);
        f.setOrientation(LinearLayout.HORIZONTAL);
        f.setGravity(Gravity.CENTER_VERTICAL);
        f.setMinimumHeight(dp(56));
        f.setPadding(dp(12), dp(8), dp(12), dp(8));
        f.setBackgroundResource(triat ? R.drawable.giny_fila_triada : R.drawable.giny_fila);
        f.setClickable(true);
        f.setFocusable(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.addView(text(nom, 16, TEXT, false));
        if (sub != null && !sub.isEmpty()) { col.addView(text(sub, 13, SUAU, false)); }
        f.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        if (triat) {
            TextView ok = text("\u2713", 18, SECCIO, true);
            ok.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            f.addView(ok);
            f.setSelected(true);
            triada = f;
        }
        f.setContentDescription(nom + (sub == null ? "" : ", " + sub));
        f.setOnClickListener(v -> tria(clau));
        ll.addView(f, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    private void tria(String clau) {
        GinyNeu.desaLloc(this, ginyId, clau);
        // Es pinta de seguida amb el que hi hagi desat i el giny es refà amb dades noves (onUpdate)
        Intent i = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        i.setComponent(new ComponentName(this, GinyNeu.class));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, new int[] {ginyId});
        sendBroadcast(i);
        Intent r = new Intent();
        r.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, ginyId);
        setResult(RESULT_OK, r);
        finish();
    }

    private TextView text(String s, float sp, int color, boolean negreta) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (negreta) { t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); }
        return t;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
