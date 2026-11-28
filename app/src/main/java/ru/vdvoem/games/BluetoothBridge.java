package ru.vdvoem.games;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;

/**
 * Мост между JavaScript (интерфейс игр) и Bluetooth Classic (RFCOMM).
 * Один телефон «создаёт игру» (сервер), второй «подключается» (клиент).
 * Сообщения — строки JSON, разделённые переводом строки.
 */
@SuppressLint("MissingPermission")
public class BluetoothBridge {

    private static final UUID APP_UUID = UUID.fromString("7a1c5e2b-3d4f-4b8a-9c61-2f0d8e7b4a19");
    private static final String SERVICE_NAME = "IgryVdvoem";

    private final MainActivity activity;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final BluetoothAdapter adapter;

    private volatile BluetoothServerSocket serverSocket;
    private volatile BluetoothSocket socket;
    private volatile OutputStream out;
    private volatile String peerName = "";
    private volatile String peerAddress = "";
    private volatile boolean pendingHost = false;
    private boolean receiverRegistered = false;

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                BluetoothDevice d = getDevice(intent);
                if (d == null) return;
                try {
                    JSONObject o = deviceJson(d);
                    emit("found", o);
                } catch (Exception ignored) { }
            } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                emit("scanEnd", new JSONObject());
            } else if (BluetoothAdapter.ACTION_STATE_CHANGED.equals(action)) {
                int st = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1);
                JSONObject o = new JSONObject();
                try { o.put("on", st == BluetoothAdapter.STATE_ON); } catch (Exception ignored) { }
                emit("state", o);
            }
        }
    };

    BluetoothBridge(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        BluetoothManager bm = (BluetoothManager) activity.getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = bm != null ? bm.getAdapter() : null;

        IntentFilter f = new IntentFilter();
        f.addAction(BluetoothDevice.ACTION_FOUND);
        f.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        f.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
        if (Build.VERSION.SDK_INT >= 33) {
            activity.registerReceiver(receiver, f, Context.RECEIVER_EXPORTED);
        } else {
            activity.registerReceiver(receiver, f);
        }
        receiverRegistered = true;
    }

    // ---------- утилиты ----------

    @SuppressWarnings("deprecation")
    private static BluetoothDevice getDevice(Intent intent) {
        if (Build.VERSION.SDK_INT >= 33) {
            return intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice.class);
        }
        return intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
    }

    private JSONObject deviceJson(BluetoothDevice d) throws Exception {
        JSONObject o = new JSONObject();
        String name = null;
        try { name = d.getName(); } catch (SecurityException ignored) { }
        o.put("name", name == null ? "" : name);
        o.put("address", d.getAddress());
        int bond = BluetoothDevice.BOND_NONE;
        try { bond = d.getBondState(); } catch (SecurityException ignored) { }
        o.put("paired", bond == BluetoothDevice.BOND_BONDED);
        int major = 0;
        try {
            if (d.getBluetoothClass() != null) major = d.getBluetoothClass().getMajorDeviceClass();
        } catch (SecurityException ignored) { }
        o.put("phone", major == android.bluetooth.BluetoothClass.Device.Major.PHONE);
        return o;
    }

    private void emit(String type, JSONObject data) {
        final String js = "window.BT&&BT._native(" + JSONObject.quote(type) + "," + data.toString() + ")";
        main.post(() -> web.evaluateJavascript(js, null));
    }

    private void emitError(String msg) {
        JSONObject o = new JSONObject();
        try { o.put("message", msg); } catch (Exception ignored) { }
        emit("error", o);
    }

    private String[] neededPermissions() {
        if (Build.VERSION.SDK_INT >= 31) {
            return new String[]{
                    Manifest.permission.BLUETOOTH_CONNECT,
                    Manifest.permission.BLUETOOTH_SCAN,
                    Manifest.permission.BLUETOOTH_ADVERTISE
            };
        }
        return new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
    }

    private boolean hasPermissions() {
        for (String p : neededPermissions()) {
            if (activity.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        }
        return true;
    }

    // ---------- API для JavaScript ----------

    @JavascriptInterface
    public String status() {
        JSONObject o = new JSONObject();
        try {
            o.put("supported", adapter != null);
            o.put("permitted", hasPermissions());
            boolean on = false;
            String name = "";
            if (adapter != null) {
                try { on = adapter.isEnabled(); } catch (SecurityException ignored) { }
                try { String n = adapter.getName(); if (n != null) name = n; } catch (SecurityException ignored) { }
            }
            o.put("enabled", on);
            o.put("name", name);
            o.put("connected", socket != null && out != null);
            o.put("hosting", serverSocket != null);
            o.put("peer", peerName);
            o.put("peerAddress", peerAddress);
        } catch (Exception ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void requestPermissions() {
        if (hasPermissions()) {
            onPermissionsResult();
            return;
        }
        main.post(() -> activity.requestPermissions(neededPermissions(), MainActivity.REQ_PERMS));
    }

    void onPermissionsResult() {
        JSONObject o = new JSONObject();
        try { o.put("granted", hasPermissions()); } catch (Exception ignored) { }
        emit("perm", o);
    }

    @JavascriptInterface
    public void enable() {
        if (adapter == null) { emitError("На этом телефоне нет Bluetooth"); return; }
        try {
            if (adapter.isEnabled()) { onEnableResult(true); return; }
        } catch (SecurityException e) { emitError("Нет разрешения на Bluetooth"); return; }
        main.post(() -> {
            try {
                activity.startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), MainActivity.REQ_ENABLE);
            } catch (Exception e) {
                emitError("Не удалось включить Bluetooth: " + e.getMessage());
            }
        });
    }

    void onEnableResult(boolean ok) {
        JSONObject o = new JSONObject();
        try { o.put("ok", ok); } catch (Exception ignored) { }
        emit("enabled", o);
    }

    @JavascriptInterface
    public String paired() {
        JSONArray arr = new JSONArray();
        if (adapter == null) return arr.toString();
        try {
            Set<BluetoothDevice> set = adapter.getBondedDevices();
            if (set != null) for (BluetoothDevice d : set) arr.put(deviceJson(d));
        } catch (Exception ignored) { }
        return arr.toString();
    }

    @JavascriptInterface
    public void startScan() {
        if (adapter == null) return;
        try {
            if (adapter.isDiscovering()) adapter.cancelDiscovery();
            if (!adapter.startDiscovery()) emitError("Не удалось начать поиск. Проверьте, что включена геолокация.");
        } catch (SecurityException e) {
            emitError("Нет разрешения на поиск устройств");
        }
    }

    @JavascriptInterface
    public void stopScan() {
        if (adapter == null) return;
        try { adapter.cancelDiscovery(); } catch (SecurityException ignored) { }
    }

    /** Ждать подключения (стать «хостом»). */
    @JavascriptInterface
    public void host() {
        if (adapter == null) { emitError("На этом телефоне нет Bluetooth"); return; }
        pendingHost = true;
        main.post(() -> {
            try {
                Intent i = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
                i.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300);
                activity.startActivityForResult(i, MainActivity.REQ_DISCOVERABLE);
            } catch (Exception e) {
                onDiscoverableResult(true);
            }
        });
    }

    void onDiscoverableResult(boolean ok) {
        // Даже если пользователь отказался от видимости — уже сопряжённые телефоны смогут подключиться.
        if (!pendingHost) return;
        pendingHost = false;
        startServer();
    }

    private void startServer() {
        stopServer();
        new Thread(() -> {
            try {
                BluetoothServerSocket ss = adapter.listenUsingInsecureRfcommWithServiceRecord(SERVICE_NAME, APP_UUID);
                serverSocket = ss;
                emit("hosting", new JSONObject());
                BluetoothSocket s = ss.accept();
                stopServer();
                if (s != null) onConnected(s, "host");
            } catch (IOException e) {
                if (serverSocket != null) emitError("Ожидание прервано: " + e.getMessage());
                serverSocket = null;
            } catch (SecurityException e) {
                emitError("Нет разрешения на Bluetooth");
            }
        }, "bt-server").start();
    }

    private void stopServer() {
        BluetoothServerSocket ss = serverSocket;
        serverSocket = null;
        if (ss != null) {
            try { ss.close(); } catch (IOException ignored) { }
        }
    }

    @JavascriptInterface
    public void stopHost() {
        pendingHost = false;
        stopServer();
        emit("hostStopped", new JSONObject());
    }

    /** Подключиться к телефону, который создал игру. */
    @JavascriptInterface
    public void connect(final String address) {
        if (adapter == null) { emitError("На этом телефоне нет Bluetooth"); return; }
        new Thread(() -> {
            try { adapter.cancelDiscovery(); } catch (SecurityException ignored) { }
            BluetoothDevice dev;
            try {
                dev = adapter.getRemoteDevice(address);
            } catch (IllegalArgumentException e) {
                emitError("Неверный адрес устройства");
                return;
            }
            BluetoothSocket s = null;
            String lastErr = "";
            for (int attempt = 0; attempt < 3 && s == null; attempt++) {
                BluetoothSocket tmp = null;
                try {
                    tmp = attempt < 2
                            ? dev.createInsecureRfcommSocketToServiceRecord(APP_UUID)
                            : dev.createRfcommSocketToServiceRecord(APP_UUID);
                    tmp.connect();
                    s = tmp;
                } catch (IOException e) {
                    lastErr = e.getMessage();
                    if (tmp != null) try { tmp.close(); } catch (IOException ignored) { }
                    try { Thread.sleep(700); } catch (InterruptedException ignored) { }
                } catch (SecurityException e) {
                    emitError("Нет разрешения на Bluetooth");
                    return;
                }
            }
            if (s == null) {
                emitError("Не удалось подключиться. На втором телефоне нажмите «Создать игру» и попробуйте снова. (" + lastErr + ")");
                return;
            }
            onConnected(s, "guest");
        }, "bt-client").start();
    }

    private void onConnected(BluetoothSocket s, String role) {
        closeSocket(false);
        socket = s;
        try {
            out = s.getOutputStream();
        } catch (IOException e) {
            emitError("Ошибка соединения");
            closeSocket(true);
            return;
        }
        String name = "";
        try {
            BluetoothDevice d = s.getRemoteDevice();
            String n = d.getName();
            name = n != null ? n : d.getAddress();
            peerAddress = d.getAddress();
        } catch (SecurityException ignored) { }
        peerName = name;
        JSONObject o = new JSONObject();
        try {
            o.put("role", role);
            o.put("peer", peerName);
            o.put("address", peerAddress);
        } catch (Exception ignored) { }
        emit("connected", o);

        final BluetoothSocket mine = s;
        new Thread(() -> {
            try {
                BufferedReader r = new BufferedReader(new InputStreamReader(mine.getInputStream(), StandardCharsets.UTF_8));
                String line;
                while ((line = r.readLine()) != null) {
                    if (line.isEmpty()) continue;
                    JSONObject m = new JSONObject();
                    try { m.put("text", line); } catch (Exception ignored) { }
                    emit("data", m);
                }
            } catch (IOException ignored) {
            }
            if (socket == mine) closeSocket(true);
        }, "bt-reader").start();
    }

    @JavascriptInterface
    public boolean send(String text) {
        final OutputStream o = out;
        if (o == null) return false;
        try {
            byte[] bytes = (text.replace('\n', ' ') + "\n").getBytes(StandardCharsets.UTF_8);
            synchronized (this) {
                o.write(bytes);
                o.flush();
            }
            return true;
        } catch (IOException e) {
            closeSocket(true);
            return false;
        }
    }

    @JavascriptInterface
    public void disconnect() {
        closeSocket(true);
    }

    private void closeSocket(boolean notify) {
        BluetoothSocket s = socket;
        socket = null;
        out = null;
        if (s != null) {
            try { s.close(); } catch (IOException ignored) { }
            if (notify) emit("disconnected", new JSONObject());
        }
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public void vibrate(int ms) {
        try {
            Vibrator v;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                v = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v == null || !v.hasVibrator()) return;
            v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(ms, 1000)), VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) { }
    }

    /** Цвет системных панелей под тему приложения. */
    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public void setSystemBars(final String color, final boolean light) {
        main.post(() -> {
            try {
                android.view.Window w = activity.getWindow();
                int c = android.graphics.Color.parseColor(color);
                w.setStatusBarColor(c);
                w.setNavigationBarColor(c);
                web.setBackgroundColor(c);
                activity.setRootColor(c);
                if (Build.VERSION.SDK_INT >= 30) {
                    android.view.WindowInsetsController ic = w.getInsetsController();
                    if (ic != null) {
                        int mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        ic.setSystemBarsAppearance(light ? mask : 0, mask);
                    }
                } else {
                    int f = w.getDecorView().getSystemUiVisibility();
                    int flags = android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    w.getDecorView().setSystemUiVisibility(light ? (f | flags) : (f & ~flags));
                }
            } catch (Exception ignored) { }
        });
    }

    @JavascriptInterface
    public void openBluetoothSettings() {
        main.post(() -> {
            try {
                activity.startActivity(new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS));
            } catch (Exception ignored) { }
        });
    }

    void shutdown() {
        stopServer();
        closeSocket(false);
        try { if (adapter != null) adapter.cancelDiscovery(); } catch (SecurityException ignored) { }
        if (receiverRegistered) {
            try { activity.unregisterReceiver(receiver); } catch (Exception ignored) { }
            receiverRegistered = false;
        }
    }
}
