package com.tlc.robotstudio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Bluetooth Classic (профиль SPP) для LEGO EV3 со стандартной прошивкой.
 *
 * Плагин bluetooth-le умеет только BLE, а EV3 работает по старому Bluetooth.
 * Этот плагин только передаёт байты: прямые команды LEGO собирает сайт (src/lib/ev3-direct.ts).
 * EV3 нужно один раз спарить с планшетом в настройках Android.
 */
@CapacitorPlugin(
    name = "Ev3Serial",
    permissions = { @Permission(alias = "bluetooth", strings = { Manifest.permission.BLUETOOTH_CONNECT }) }
)
public class Ev3SerialPlugin extends Plugin {

    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");
    private static final int EV3_DEVICE_CLASS = 0x0804; // Игрушка / робот.

    private BluetoothSocket socket;
    private OutputStream output;
    private Thread reader;

    /** Список спаренных устройств в окне Android; EV3 стоят первыми. */
    @PluginMethod
    public void pickDevice(PluginCall call) {
        if (needsPermission()) {
            requestPermissionForAlias("bluetooth", call, "pickAfterPermission");
            return;
        }
        showPicker(call);
    }

    @PermissionCallback
    private void pickAfterPermission(PluginCall call) {
        if (needsPermission()) {
            call.reject("Разрешите приложению доступ к Bluetooth.", "PERMISSION_DENIED");
            return;
        }
        showPicker(call);
    }

    @SuppressLint("MissingPermission")
    private void showPicker(PluginCall call) {
        BluetoothAdapter adapter = adapter();
        if (adapter == null) {
            call.reject("На этом устройстве нет Bluetooth.", "UNAVAILABLE");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Включите Bluetooth на планшете.", "DISABLED");
            return;
        }
        List<BluetoothDevice> ev3 = new ArrayList<>();
        List<BluetoothDevice> other = new ArrayList<>();
        for (BluetoothDevice device : adapter.getBondedDevices()) {
            if (looksLikeEv3(device)) ev3.add(device);
            else other.add(device);
        }
        final List<BluetoothDevice> devices = new ArrayList<>(ev3);
        devices.addAll(other);
        if (devices.isEmpty()) {
            call.reject("Сначала соедините EV3 с планшетом в настройках Bluetooth (код 1234).", "NO_DEVICES");
            return;
        }
        final String[] labels = new String[devices.size()];
        for (int i = 0; i < devices.size(); i++) {
            String name = devices.get(i).getName();
            labels[i] = name != null && !name.isEmpty() ? name : devices.get(i).getAddress();
        }
        getActivity().runOnUiThread(() -> {
            final boolean[] answered = { false };
            new AlertDialog.Builder(getActivity())
                .setTitle("Выберите EV3")
                .setItems(labels, (dialog, which) -> {
                    answered[0] = true;
                    JSObject result = new JSObject();
                    result.put("address", devices.get(which).getAddress());
                    result.put("name", labels[which]);
                    call.resolve(result);
                })
                .setOnDismissListener(dialog -> {
                    if (!answered[0]) call.reject("Подключение отменено.", "CANCELLED");
                })
                .show();
        });
    }

    @SuppressLint("MissingPermission")
    private boolean looksLikeEv3(BluetoothDevice device) {
        String name = device.getName();
        BluetoothClass type = device.getBluetoothClass();
        return (name != null && name.toUpperCase().contains("EV3")) || (type != null && type.getDeviceClass() == EV3_DEVICE_CLASS);
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Неверный адрес EV3.", "BAD_ADDRESS");
            return;
        }
        if (needsPermission()) {
            call.reject("Разрешите приложению доступ к Bluetooth.", "PERMISSION_DENIED");
            return;
        }
        BluetoothAdapter adapter = adapter();
        if (adapter == null) {
            call.reject("На этом устройстве нет Bluetooth.", "UNAVAILABLE");
            return;
        }
        closeSocket();
        // Соединение занимает секунды: не держим поток интерфейса.
        new Thread(() -> {
            try {
                BluetoothSocket opened = open(adapter, adapter.getRemoteDevice(address));
                synchronized (this) {
                    socket = opened;
                    output = opened.getOutputStream();
                }
                startReader(opened);
                call.resolve();
            } catch (IOException | SecurityException error) {
                closeSocket();
                call.reject("Не удалось подключиться к EV3. Проверьте, что он включён и рядом.", "CONNECT_FAILED");
            }
        }, "ev3-connect").start();
    }

    @SuppressLint("MissingPermission")
    private BluetoothSocket open(BluetoothAdapter adapter, BluetoothDevice device) throws IOException {
        adapter.cancelDiscovery();
        BluetoothSocket attempt = device.createRfcommSocketToServiceRecord(SPP_UUID);
        try {
            attempt.connect();
            return attempt;
        } catch (IOException first) {
            try { attempt.close(); } catch (IOException ignored) { }
            // Некоторые Android не находят службу SPP у EV3 по SDP; EV3 всегда слушает канал 1.
            try {
                Method method = device.getClass().getMethod("createRfcommSocket", int.class);
                BluetoothSocket fallback = (BluetoothSocket) method.invoke(device, 1);
                fallback.connect();
                return fallback;
            } catch (IOException second) {
                throw second;
            } catch (Exception reflection) {
                throw first;
            }
        }
    }

    private void startReader(BluetoothSocket opened) {
        reader = new Thread(() -> {
            byte[] buffer = new byte[1024];
            try {
                InputStream input = opened.getInputStream();
                while (true) {
                    int count = input.read(buffer);
                    if (count < 0) break;
                    if (count == 0) continue;
                    JSObject event = new JSObject();
                    event.put("data", Base64.encodeToString(buffer, 0, count, Base64.NO_WRAP));
                    notifyListeners("data", event);
                }
            } catch (IOException ignored) {
                // Сокет закрыт или связь пропала.
            }
            boolean current;
            synchronized (this) { current = socket == opened; }
            if (current) {
                closeSocket();
                notifyListeners("disconnected", new JSObject());
            }
        }, "ev3-reader");
        reader.start();
    }

    @PluginMethod
    public void write(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("Нет данных.", "BAD_DATA");
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(data, Base64.NO_WRAP);
        } catch (IllegalArgumentException error) {
            call.reject("Нет данных.", "BAD_DATA");
            return;
        }
        OutputStream stream;
        synchronized (this) { stream = output; }
        if (stream == null) {
            call.reject("EV3 не подключён.", "NOT_CONNECTED");
            return;
        }
        try {
            stream.write(bytes);
            stream.flush();
            call.resolve();
        } catch (IOException error) {
            call.reject("Связь с EV3 потеряна.", "WRITE_FAILED");
        }
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        closeSocket();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        closeSocket();
        super.handleOnDestroy();
    }

    private synchronized void closeSocket() {
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) { }
        }
        socket = null;
        output = null;
        reader = null;
    }

    private boolean needsPermission() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && getPermissionState("bluetooth") != PermissionState.GRANTED;
    }

    private BluetoothAdapter adapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return manager != null ? manager.getAdapter() : null;
    }
}
