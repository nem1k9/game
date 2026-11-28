/* Bluetooth-слой.
 * На Android — нативный мост window.AndroidBT (RFCOMM).
 * В браузере — эмуляция через BroadcastChannel (две вкладки = два телефона), удобно для проверки.
 */
window.BT = (function () {
  const native = window.AndroidBT || null;
  const listeners = {};

  function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }
  function emit(type, data) { (listeners[type] || []).slice().forEach(fn => { try { fn(data || {}); } catch (e) { console.error(e); } }); }

  let state = { connected: false, role: null, peer: '', hosting: false };

  function handle(type, data) {
    if (type === 'data') {
      let msg;
      try { msg = JSON.parse(data.text); } catch (e) { return; }
      emit('message', msg);
      return;
    }
    if (type === 'connected') { state.connected = true; state.role = data.role; state.peer = data.peer || 'Телефон'; state.hosting = false; }
    if (type === 'disconnected') { state.connected = false; state.role = null; }
    if (type === 'hosting') state.hosting = true;
    if (type === 'hostStopped') state.hosting = false;
    emit(type, data);
  }

  /* ---------- эмуляция ---------- */
  function makeMock() {
    const id = Math.random().toString(16).slice(2, 8).toUpperCase();
    const name = 'Браузер ' + id.slice(0, 4);
    let ch = null;
    try { ch = new BroadcastChannel('vdvoem-bt'); } catch (e) { }
    let hosting = false, peer = null, scanTimer = null;
    const post = m => ch && ch.postMessage(Object.assign({ from: id, fromName: name }, m));
    const later = (fn, ms) => setTimeout(fn, ms || 60);
    if (ch) ch.onmessage = ev => {
      const m = ev.data;
      if (m.to && m.to !== id) return;
      if (m.k === 'scan' && hosting) post({ k: 'adv', to: m.from });
      if (m.k === 'adv') handle('found', { name: m.fromName, address: m.from, paired: false, phone: true });
      if (m.k === 'conn' && hosting && !peer) {
        peer = m.from; hosting = false;
        post({ k: 'acc', to: m.from });
        handle('connected', { role: 'host', peer: m.fromName, address: m.from });
      }
      if (m.k === 'acc') { peer = m.from; handle('connected', { role: 'guest', peer: m.fromName, address: m.from }); }
      if (m.k === 'data' && m.from === peer) handle('data', { text: m.text });
      if (m.k === 'bye' && m.from === peer) { peer = null; handle('disconnected', {}); }
    };
    window.addEventListener('beforeunload', () => { if (peer) post({ k: 'bye', to: peer }); });
    return {
      status: () => JSON.stringify({ supported: !!ch, permitted: true, enabled: true, name, connected: !!peer, hosting, peer: state.peer }),
      requestPermissions: () => later(() => handle('perm', { granted: true })),
      enable: () => later(() => handle('enabled', { ok: true })),
      paired: () => '[]',
      startScan: () => { post({ k: 'scan' }); clearTimeout(scanTimer); scanTimer = setTimeout(() => handle('scanEnd', {}), 2500); },
      stopScan: () => clearTimeout(scanTimer),
      host: () => { hosting = true; later(() => handle('hosting', {})); },
      stopHost: () => { hosting = false; later(() => handle('hostStopped', {})); },
      connect: addr => { post({ k: 'conn', to: addr }); setTimeout(() => { if (!peer) handle('error', { message: 'Не удалось подключиться' }); }, 3000); },
      send: text => { if (!peer) return false; post({ k: 'data', to: peer, text }); return true; },
      disconnect: () => { if (peer) { post({ k: 'bye', to: peer }); peer = null; later(() => handle('disconnected', {})); } },
      vibrate: ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } },
      openBluetoothSettings: () => { }
    };
  }

  const impl = native || makeMock();

  function once(type) {
    return new Promise(res => {
      const fn = d => { listeners[type] = (listeners[type] || []).filter(f => f !== fn); res(d); };
      on(type, fn);
    });
  }

  return {
    isNative: !!native,
    on,
    _native: handle,
    get state() { return state; },
    status() { try { return JSON.parse(impl.status()); } catch (e) { return { supported: false }; } },
    /** Разрешения + включение адаптера. Возвращает true/false. */
    async prepare() {
      let st = this.status();
      if (!st.supported) throw new Error('На этом устройстве нет Bluetooth');
      if (!st.permitted) {
        const p = once('perm'); impl.requestPermissions();
        const r = await p;
        if (!r.granted) throw new Error('Без разрешения «Устройства поблизости» Bluetooth не работает');
      }
      st = this.status();
      if (!st.enabled) {
        const p = once('enabled'); impl.enable();
        const r = await p;
        if (!r.ok) throw new Error('Bluetooth выключен');
      }
      return true;
    },
    paired() { try { return JSON.parse(impl.paired()); } catch (e) { return []; } },
    startScan() { impl.startScan(); },
    stopScan() { impl.stopScan(); },
    host() { impl.host(); },
    stopHost() { impl.stopHost(); },
    connect(addr) { impl.connect(addr); },
    send(obj) { return impl.send(JSON.stringify(obj)); },
    disconnect() { impl.disconnect(); },
    vibrate(ms) { impl.vibrate(ms | 0); },
    openSettings() { impl.openBluetoothSettings(); },
    setBars(color, light) { if (native && native.setSystemBars) try { native.setSystemBars(color, light); } catch (e) { } }
  };
})();
