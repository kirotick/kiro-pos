package com.kirotick.pos;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;

/**
 * Sends the KIRO bill picture to one customer's WhatsApp chat (owner request 27 Dec 2026).
 *
 * The KIRO page (inside this app) opens kirowa://bill with two extras: "phone" (country code + number, digits only)
 * and "img" (the bill picture, JPEG, base64). This screen saves the picture in the app's own cache (never shared
 * storage), and opens WhatsApp's share with the picture plus WhatsApp's chat hint ("jid"), so WhatsApp can open that
 * customer's chat directly. The cashier still taps Send in WhatsApp: nothing is sent by itself.
 *
 * Honest limits: the "jid" hint is not an official WhatsApp feature; if WhatsApp ignores it, WhatsApp shows its own
 * chat picker instead. If neither WhatsApp nor WhatsApp Business is installed, Android's share menu opens.
 * Anything that is not a small JPEG or a plain phone number is refused (any app or page can open this screen).
 */
public class WaSendActivity extends Activity {
    static final int MAX_BYTES = 1_500_000;   // a bill picture is ~100 KB; refuse anything far bigger

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        try {
            Intent in = getIntent();
            String phone = in.getStringExtra("phone");
            String img = in.getStringExtra("img");
            if (phone == null || !phone.matches("[0-9]{10,15}") || img == null || img.length() > MAX_BYTES * 2) { finish(); return; }
            byte[] jpg = Base64.decode(img, Base64.DEFAULT);
            if (jpg.length < 4 || jpg.length > MAX_BYTES || (jpg[0] & 0xFF) != 0xFF || (jpg[1] & 0xFF) != 0xD8) { finish(); return; }   // JPEG only

            File dir = new File(getCacheDir(), "bills");
            if (!dir.exists() && !dir.mkdirs()) { finish(); return; }
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();                 // keep only the latest bill picture
            File file = new File(dir, "KIRO-bill-" + System.currentTimeMillis() + ".jpg");
            try (FileOutputStream out = new FileOutputStream(file)) { out.write(jpg); }
            Uri uri = FileProvider.getUriForFile(this, getString(R.string.provider_authority), file);

            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/jpeg");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra("jid", phone + "@s.whatsapp.net");           // WhatsApp's chat hint (not official)
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (!open(send, "com.whatsapp") && !open(send, "com.whatsapp.w4b")) {
                send.setPackage(null);
                send.removeExtra("jid");
                startActivity(Intent.createChooser(send, "Send bill"));
            }
        } catch (Exception e) {
            // A bad request or a full phone: nothing to send. The KIRO page keeps its own Send bill picture button.
        }
        finish();
    }

    private boolean open(Intent send, String pkg) {
        try {
            Intent i = new Intent(send);
            i.setPackage(pkg);
            startActivity(i);
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }
}
