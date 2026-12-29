// Pruebas de La Justicia con repositorios de git reales (temporales): node pruebas/justicia.test.js
"use strict";
const { execFileSync, execFile, spawnSync } = require("child_process");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const J = require("../nucleo/justicia.js");

let ok = 0, fallos = 0;
const check = (c, n) => { if (c) ok++; else { fallos++; console.log("FALLA: " + n); } };

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "justicia-"));
  const g = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
  g("init", "-q", "-b", "main");
  g("config", "user.name", "Prueba");
  g("config", "user.email", "prueba@example.com");
  g("config", "core.hooksPath", ".git/hooks");
  return { dir, g, escribir: (r, t) => { fs.mkdirSync(path.dirname(path.join(dir, r)), { recursive: true }); fs.writeFileSync(path.join(dir, r), t); } };
}

(async () => {
  // La extensión lleva una copia del motor: si se olvida copiarla, publica una versión vieja.
  const motor = (r) => fs.readFileSync(path.join(__dirname, "..", r), "utf8").replace(/\r\n/g, "\n");
  check(motor("nucleo/justicia.js") === motor("vscode/justicia.js"), "vscode/justicia.js es igual a nucleo/justicia.js (cópialo)");

  // ---------- avisos ----------
  const r = repo();
  r.escribir("src/app.js", "const a = 1;\nconsole.log(a);\nconst api_key = \"abcdef1234567890\";\n// TODO: mejorar\n");
  r.escribir(".env", "GEMINI_API_KEY=AIza" + "x".repeat(35) + "\n");
  r.escribir(".env.example", "GEMINI_API_KEY=\n");
  r.escribir("Main.kt", "fun main() {\n    Log.d(\"T\", \"hola\")\n}\n");
  r.escribir("conflicto.txt", "a\n<<<<<<< HEAD\nb\n=======\nc\n>>>>>>> rama\n");
  r.escribir("build/salida.txt", "generado\n");
  r.escribir("app.apk", Buffer.from([0, 1, 2, 3, 0, 255]));
  r.escribir("gradle/wrapper/gradle-wrapper.jar", Buffer.from([0, 1, 2]));
  r.escribir("db.json", "{\"conn\": \"server=x;uid=u;password=Secreta123;\"}\n");
  r.g("add", "-A");
  const cambios = J.cambiosEnStaging(r.dir);
  check(cambios.archivos.length === 9, "9 archivos en staging: " + cambios.archivos.length);
  const avisos = J.revisar(cambios);
  const hay = (regla, archivo) => avisos.some((a) => a.regla === regla && a.archivo === archivo);
  check(hay("archivo-sensible", ".env"), ".env sensible");
  check(!hay("archivo-sensible", ".env.example"), ".env.example permitido");
  check(hay("secreto", ".env"), "clave de Google en .env");
  check(hay("secreto", "src/app.js"), "api_key en el código");
  check(avisos.find((a) => a.regla === "secreto" && a.archivo === "src/app.js").linea === 3, "línea del secreto = 3");
  check(hay("depuracion", "src/app.js"), "console.log");
  check(hay("depuracion", "Main.kt"), "Log.d en Kotlin");
  check(hay("pendientes", "src/app.js"), "TODO");
  check(avisos.filter((a) => a.regla === "conflicto").length === 3, "tres marcas de conflicto");
  check(hay("carpeta-generada", "build/salida.txt"), "carpeta build");
  check(hay("binario", "app.apk"), "apk binario");
  check(!avisos.some((a) => a.archivo === "gradle/wrapper/gradle-wrapper.jar"), "gradle-wrapper.jar permitido");
  check(hay("secreto", "db.json"), "contraseña en cadena de conexión");
  check(avisos[0].gravedad === "alta" && avisos[avisos.length - 1].gravedad === "info", "ordenados por gravedad");
  check(J.textoAvisos(avisos).includes("no bloquea"), "texto de avisos");
  check(!J.ocultarSecretos(cambios.diff).includes("AIza" + "x".repeat(35)), "los secretos se ocultan antes de mandarlos");

  // ---------- limpio ----------
  const l = repo();
  l.escribir("README.md", "# Hola\n");
  l.g("add", "-A");
  const cl = J.cambiosEnStaging(l.dir);
  check(J.revisar(cl).length === 0, "sin avisos en un README");
  check(J.mensajePorReglas(cl) === "docs: agrega README.md", "mensaje por reglas docs: " + J.mensajePorReglas(cl));

  // ---------- mensaje por reglas ----------
  l.g("commit", "-q", "-m", "inicio");
  l.escribir("src/a.js", "1\n"); l.escribir("src/b.js", "2\n");
  l.g("add", "-A");
  check(J.mensajePorReglas(J.cambiosEnStaging(l.dir)) === "feat(src): agrega 2 archivos", "feat(src): " + J.mensajePorReglas(J.cambiosEnStaging(l.dir)));
  l.g("commit", "-q", "-m", "dos");
  l.escribir("src/a.js", "1\n2\n");
  l.g("add", "-A");
  check(J.mensajePorReglas(J.cambiosEnStaging(l.dir)) === "chore(src): actualiza a.js", "chore: " + J.mensajePorReglas(J.cambiosEnStaging(l.dir)));

  // ---------- Gemini (simulado) ----------
  let pedido = null;
  const fetchOk = async (url, op) => { pedido = { url, op }; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "```\nfeat(src): agrega validación de entrada\n```" }] } }] }) }; };
  const g1 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { clave: "CLAVE", modelo: "gemini-x", fetch: fetchOk });
  check(g1.fuente === "gemini" && g1.mensaje === "feat(src): agrega validación de entrada", "mensaje de Gemini limpio: " + g1.mensaje);
  check(pedido.url.includes("/models/gemini-x:generateContent") && pedido.op.headers["x-goog-api-key"] === "CLAVE", "llamada a Gemini bien formada");
  check(JSON.parse(pedido.op.body).contents[0].parts[0].text.includes("Conventional Commits"), "instrucciones en el pedido");
  const g2 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { clave: "X", fetch: async () => ({ ok: false, status: 429 }) });
  check(g2.fuente === "reglas" && /límite/.test(g2.aviso), "límite de Gemini → reglas");
  const g3 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { clave: "", fetch: fetchOk });
  check(g3.fuente === "reglas" && /Sin clave/.test(g3.aviso), "sin clave → reglas");
  const g4 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { clave: "X", fetch: async () => { throw new Error("sin red"); } });
  check(g4.fuente === "reglas" && /sin red/.test(g4.aviso), "sin red → reglas");

  // ---------- ganchos de verdad ----------
  const h = repo();
  const inst = J.instalar(h.dir, false);
  check(fs.existsSync(path.join(inst.dir, "pre-commit")) && fs.existsSync(path.join(inst.dir, "prepare-commit-msg")), "ganchos instalados");
  h.escribir("app.js", "console.log('x');\n");
  h.g("add", "-A");
  // commit sin -m: git abre el "editor" (aquí uno que no cambia nada) y usa el mensaje sugerido
  const env = Object.assign({}, process.env, { GIT_EDITOR: "true", GEMINI_API_KEY: "" });
  const salida = execFileSync("git", ["commit"], { cwd: h.dir, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
  const mensaje = h.g("log", "-1", "--format=%B").trim();
  check(mensaje === "feat: agrega app.js", "el commit quedó con el mensaje sugerido: «" + mensaje + "»");
  // commit con -m: no toca el mensaje del usuario y no bloquea aunque haya avisos
  h.escribir("otro.js", "console.log('y');\n");
  h.g("add", "-A");
  execFileSync("git", ["commit", "-m", "mi mensaje"], { cwd: h.dir, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] });
  check(h.g("log", "-1", "--format=%B").trim() === "mi mensaje", "respeta el mensaje escrito por el usuario");
  J.desinstalar(h.dir, false);
  check(!fs.existsSync(path.join(inst.dir, "pre-commit")), "ganchos quitados");

  // gancho previo existente se respeta
  const p = repo();
  fs.mkdirSync(path.join(p.dir, ".git", "hooks"), { recursive: true });
  fs.writeFileSync(path.join(p.dir, ".git", "hooks", "pre-commit"), "#!/bin/sh\necho mio\n");
  J.instalar(p.dir, false);
  check(fs.existsSync(path.join(p.dir, ".git", "hooks", "pre-commit.antes-de-justicia")), "guarda el gancho anterior");
  J.desinstalar(p.dir, false);
  check(fs.readFileSync(path.join(p.dir, ".git", "hooks", "pre-commit"), "utf8").includes("mio"), "lo restaura al desinstalar");

  // ---------- Ollama: URL y petición (sin red) ----------
  for (const ok1 of ["http://localhost:11434", "http://127.0.0.1:11434/", "http://[::1]:11434", "http://localhost"]) check(J.validarUrlOllama(ok1).ok, "URL permitida: " + ok1);
  for (const mala of ["http://192.168.1.5:11434", "https://localhost:11434", "http://ollama.miempresa.com", "http://localhost.evil.com:11434", "http://user:x@localhost:11434", "http://0.0.0.0:11434", "file:///etc/passwd", "no es url", "ftp://localhost"]) {
    const v = J.validarUrlOllama(mala);
    check(!v.ok && /PC|válida/.test(v.motivo), "URL rechazada: " + mala);
  }
  check(J.validarUrlOllama("").base === "http://localhost:11434", "URL vacía → la de por defecto");
  const pet = J.peticionOllama(J.cambiosEnStaging(l.dir), { url: "http://localhost:11434/", modelo: "qwen3.5:4b" });
  check(pet.ok && pet.url === "http://localhost:11434/api/chat", "petición a /api/chat: " + pet.url);
  check(pet.cuerpo.model === "qwen3.5:4b" && pet.cuerpo.stream === false && pet.cuerpo.think === false, "cuerpo: model, stream:false, think:false");
  check(pet.cuerpo.options.temperature === 0.2 && pet.cuerpo.options.num_predict === 400, "opciones de Ollama");
  check(pet.cuerpo.messages.length === 1 && pet.cuerpo.messages[0].role === "user" && pet.cuerpo.messages[0].content.includes("Conventional Commits"), "mismo prompt que Gemini");
  check(pet.cuerpo.messages[0].content === JSON.parse(pedido.op.body).contents[0].parts[0].text, "el texto es idéntico al de Gemini");
  check(!J.peticionOllama(J.cambiosEnStaging(l.dir), { url: "http://10.0.0.2:11434" }).ok, "petición con host ajeno → rechazada");

  // ---------- Ollama: respuestas simuladas ----------
  let pedidoO = null;
  const fetchOllama = async (url, op) => { pedidoO = { url, op }; return { ok: true, status: 200, json: async () => ({ message: { role: "assistant", content: "fix(src): corrige el cálculo\n" } }) }; };
  const o1 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", clave: "NO-DEBE-USARSE", fetch: fetchOllama });
  check(o1.fuente === "ollama" && o1.mensaje === "fix(src): corrige el cálculo" && o1.aviso === null, "mensaje de Ollama: " + o1.mensaje);
  check(pedidoO.url === "http://localhost:11434/api/chat" && pedidoO.op.method === "POST", "POST a /api/chat");
  check(!JSON.stringify(pedidoO.op.headers).includes("NO-DEBE-USARSE") && !pedidoO.op.body.includes("NO-DEBE-USARSE"), "con Ollama no se manda ninguna clave");
  const o2 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", fetch: async () => { throw new TypeError("fetch failed"); } });
  check(o2.fuente === "reglas" && /Abre la app de Ollama|abre la app de Ollama/.test(o2.aviso), "Ollama apagado → mensaje claro: " + o2.aviso);
  const o3 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", ollamaModelo: "otro:1b", fetch: async () => ({ ok: false, status: 404 }) });
  check(o3.fuente === "reglas" && o3.aviso.includes("ollama pull otro:1b"), "modelo no instalado → ollama pull");
  const o4 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", fetch: async () => ({ ok: true, status: 200, json: async () => ({ message: { content: "  " } }) }) });
  check(o4.fuente === "reglas" && /no devolvió texto/.test(o4.aviso), "respuesta vacía → reglas");
  let llamado = false;
  const o5 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", ollamaUrl: "http://example.com:11434", fetch: async () => { llamado = true; return fetchOllama(); } });
  check(!llamado && o5.fuente === "reglas" && /solo se permite en este PC/.test(o5.aviso), "host ajeno: ni siquiera se llama a la red");
  const o6 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", tiempoMs: 30,
    fetch: (url, op) => new Promise((_, rechazar) => op.signal.addEventListener("abort", () => rechazar(Object.assign(new Error("abortado"), { name: "AbortError" })))) });
  check(o6.fuente === "reglas" && /tardó demasiado/.test(o6.aviso), "tiempo agotado → reglas");

  check(pedidoO.op.redirect === "error", "Ollama: redirect:\"error\" (un 3xx no lleva el diff a otro host)");
  const o7 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", fetch: async () => { throw new TypeError("redirect mode is set to error"); } });
  check(o7.fuente === "reglas", "una redirección se trata como fallo → reglas");

  // ---------- sin IA ----------
  let llamadoIA = false;
  const fetchEspia = async () => { llamadoIA = true; return fetchOk(); };
  const s1 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "reglas", clave: "X", fetch: fetchEspia });
  check(!llamadoIA && s1.fuente === "reglas" && s1.mensaje && s1.aviso === null, "proveedor=reglas: sin IA y sin llamadas");
  process.env.JUSTICIA_SIN_IA = "1";
  const s2 = await J.sugerirMensaje(J.cambiosEnStaging(l.dir), { proveedor: "ollama", clave: "X", fetch: fetchEspia });
  delete process.env.JUSTICIA_SIN_IA;
  check(!llamadoIA && s2.fuente === "reglas", "JUSTICIA_SIN_IA=1: sin IA aunque haya proveedor");
  check(J.OLLAMA_TIEMPO_GANCHO_MS === 30000, "tiempo de los ganchos: 30 s");

  // ---------- clave solo en almacén seguro: config.json ----------
  const appdata = fs.mkdtempSync(path.join(os.tmpdir(), "justicia-cfg-"));
  const appdataAntes = process.env.APPDATA, envAntes = { k: process.env.GEMINI_API_KEY, p: process.env.JUSTICIA_PROVEEDOR };
  process.env.APPDATA = appdata; delete process.env.GEMINI_API_KEY; delete process.env.JUSTICIA_PROVEEDOR;
  const cfgRuta = J.rutaConfig();
  fs.mkdirSync(path.dirname(cfgRuta), { recursive: true });
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "CLAVE-VIEJA-123", modelo: "gemini-x", proveedor: "ollama", ollamaModelo: "m:1b" }, null, 2));
  const guardado = {}; // almacén simulado
  const almacen = { leer: async () => guardado.k, guardar: async (c) => { guardado.k = c; } };
  const m1 = await J.migrarClaveAlmacenSeguro(almacen);
  const trasMigrar = JSON.parse(fs.readFileSync(cfgRuta, "utf8"));
  check(m1.migrada && guardado.k === "CLAVE-VIEJA-123", "la clave pasó al almacén seguro");
  check(!("clave" in trasMigrar) && !fs.readFileSync(cfgRuta, "utf8").includes("CLAVE-VIEJA"), "la clave ya no está en config.json");
  check(trasMigrar.modelo === "gemini-x" && trasMigrar.proveedor === "ollama" && trasMigrar.ollamaModelo === "m:1b", "se conservan los demás campos");
  check((await J.migrarClaveAlmacenSeguro(almacen)).migrada === false, "segunda vez: no hay nada que migrar (el aviso sale una sola vez)");
  // si ya había una clave DISTINTA en el almacén: no se pisa ni se borra nada, se avisa del conflicto
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "OTRA", modelo: "m" }));
  guardado.k = "YA-ESTABA";
  const mc = await J.migrarClaveAlmacenSeguro(almacen);
  check(!mc.migrada && mc.conflicto && guardado.k === "YA-ESTABA" && J.leerArchivoConfig().clave === "OTRA", "clave distinta en el almacén: se conservan las dos y se avisa");
  check(!JSON.stringify(mc).includes("OTRA") && !JSON.stringify(mc).includes("YA-ESTABA"), "el aviso de conflicto no incluye ninguna clave");
  // misma clave en los dos sitios: se limpia el archivo
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "IGUAL", modelo: "m" }));
  guardado.k = "IGUAL";
  check((await J.migrarClaveAlmacenSeguro(almacen)).migrada && !("clave" in J.leerArchivoConfig()), "misma clave en el almacén: se limpia el archivo");
  // un almacén que dice guardar pero devuelve otra cosa: no se borra
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "SE-QUEDA-2", modelo: "m" }));
  const mentiroso = await J.migrarClaveAlmacenSeguro({ leer: async () => undefined, guardar: async () => {} });
  check(!mentiroso.migrada && J.leerArchivoConfig().clave === "SE-QUEDA-2", "si leer() no devuelve la misma clave, no se borra del JSON");
  const mentiroso2 = await J.migrarClaveAlmacenSeguro({ leer: (() => { let n = 0; return async () => (n++ === 0 ? undefined : "OTRA-COSA"); })(), guardar: async () => {} });
  check(!mentiroso2.migrada && J.leerArchivoConfig().clave === "SE-QUEDA-2", "si leer() devuelve una clave distinta tras guardar, no se borra");
  // BOM UTF-8 (PowerShell 5): se lee, se migra y se conservan los demás campos
  fs.writeFileSync(cfgRuta, "\uFEFF" + JSON.stringify({ clave: "CON-BOM", modelo: "mb", proveedor: "ollama" }));
  check(J.leerArchivoConfig().modelo === "mb", "config.json con BOM se lee");
  guardado.k = undefined;
  check((await J.migrarClaveAlmacenSeguro(almacen)).migrada && guardado.k === "CON-BOM" && J.leerArchivoConfig().proveedor === "ollama" && !("clave" in J.leerArchivoConfig()), "con BOM: migra y conserva los demás campos");
  fs.writeFileSync(cfgRuta, "\uFEFF" + JSON.stringify({ modelo: "mb", proveedor: "ollama" }));
  J.guardarConfig({ ollamaModelo: "z:1b" });
  const trasBom = J.leerArchivoConfig();
  check(trasBom.modelo === "mb" && trasBom.proveedor === "ollama" && trasBom.ollamaModelo === "z:1b", "con BOM, guardarConfig no borra los demás campos");
  // archivo corrupto: no se sobrescribe y se avisa
  fs.writeFileSync(cfgRuta, "{ esto no es json, \"clave\": \"ENCERRADA\"");
  const corrupto = fs.readFileSync(cfgRuta, "utf8");
  let lanzo = "";
  try { J.guardarConfig({ proveedor: "ollama" }); } catch (e) { lanzo = e.message; }
  check(/no es un JSON válido/.test(lanzo) && fs.readFileSync(cfgRuta, "utf8") === corrupto, "guardarConfig no sobrescribe un archivo corrupto y avisa");
  check(!lanzo.includes("ENCERRADA"), "el aviso de archivo corrupto no muestra su contenido");
  const mcor = await J.migrarClaveAlmacenSeguro(almacen);
  check(!mcor.migrada && /no es un JSON válido/.test(mcor.motivo) && fs.readFileSync(cfgRuta, "utf8") === corrupto, "migración con archivo corrupto: avisa y no toca nada");
  fs.writeFileSync(cfgRuta, "  \n");
  check(J.leerArchivoConfigEstricto().error === null, "archivo vacío no es un error");
  // escritura atómica: sin temporales sobrantes
  fs.writeFileSync(cfgRuta, JSON.stringify({ modelo: "m" }));
  J.guardarConfig({ proveedor: "ollama" });
  check(fs.readdirSync(path.dirname(cfgRuta)).every((n) => !n.endsWith(".tmp")), "no quedan archivos temporales");
  check(JSON.parse(fs.readFileSync(cfgRuta, "utf8")).proveedor === "ollama", "escritura atómica guarda el contenido");
  {
    // si falla el renombrado (ruta es una carpeta), el original sigue intacto y se limpia el temporal
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "justicia-at-"));
    process.env.APPDATA = carpeta;
    fs.mkdirSync(J.rutaConfig(), { recursive: true }); // config.json es una carpeta: el rename falla
    let falla = false;
    try { J.guardarConfig({ proveedor: "ollama" }); } catch (e) { falla = true; }
    check(falla && fs.readdirSync(path.dirname(J.rutaConfig())).every((n) => !n.endsWith(".tmp")), "si falla el renombrado se limpia el temporal");
    process.env.APPDATA = appdata;
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
  // si el almacén falla, NO se borra nada
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "SE-QUEDA", modelo: "m" }));
  const roto = await J.migrarClaveAlmacenSeguro({ leer: async () => undefined, guardar: async () => { throw new Error("sin llavero"); } });
  check(!roto.migrada && roto.motivo === "sin llavero" && J.leerArchivoConfig().clave === "SE-QUEDA", "si el almacén falla, el archivo queda intacto");
  check(!JSON.stringify(roto).includes("SE-QUEDA"), "el resultado nunca incluye la clave");
  // guardarConfig nunca escribe clave
  J.guardarConfig({ clave: "NO", proveedor: "ollama", ollamaUrl: "http://localhost:11434" });
  const g5 = J.leerArchivoConfig();
  check(!("clave" in g5) && g5.proveedor === "ollama" && g5.modelo === "m", "guardarConfig no escribe la clave y mezcla con lo que había");
  // leerConfig: proveedor, valores por defecto y entorno
  fs.writeFileSync(cfgRuta, JSON.stringify({ modelo: "m" }));
  let c0 = J.leerConfig();
  check(c0.proveedor === "gemini" && c0.ollamaUrl === "http://localhost:11434" && c0.ollamaModelo === "qwen3.5:4b" && c0.clave === "", "valores por defecto: gemini, localhost:11434, qwen3.5:4b");
  process.env.GEMINI_API_KEY = "DE-ENTORNO";
  check(J.leerConfig().clave === "DE-ENTORNO", "los ganchos usan GEMINI_API_KEY");
  delete process.env.GEMINI_API_KEY;
  fs.writeFileSync(cfgRuta, JSON.stringify({ proveedor: "ollama", ollamaUrl: "http://127.0.0.1:9", ollamaModelo: "x:2b" }));
  c0 = J.leerConfig();
  check(c0.proveedor === "ollama" && c0.ollamaUrl === "http://127.0.0.1:9" && c0.ollamaModelo === "x:2b", "el CLI lee proveedor/ollamaUrl/ollamaModelo del JSON");
  fs.writeFileSync(cfgRuta, JSON.stringify({ proveedor: "raro" }));
  check(J.leerConfig().proveedor === "gemini", "proveedor desconocido → gemini");

  // CLI configurar: nunca guarda claves
  const cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), ...a], { encoding: "utf8", env: Object.assign({}, process.env, { APPDATA: appdata }) });
  fs.writeFileSync(cfgRuta, "{}");
  const cc1 = cli("configurar", "AIza" + "y".repeat(35));
  check(cc1.status === 1 && !cc1.stdout.includes("yyyy") && !fs.readFileSync(cfgRuta, "utf8").includes("yyyy"), "configurar <clave> se rechaza y no la escribe ni la repite");
  check(cli("configurar", "proveedor=ollama", "ollamaModelo=qwen3.5:4b").status === 0 && J.leerArchivoConfig().proveedor === "ollama", "configurar proveedor=ollama");
  check(cli("configurar", "ollamaUrl=http://servidor-ajeno:11434").status === 1 && !J.leerArchivoConfig().ollamaUrl, "configurar rechaza un host ajeno");
  check(cli("configurar", "proveedor=reglas").status === 0 && J.leerConfig().proveedor === "reglas", "configurar proveedor=reglas es válido");
  check(cli("configurar", "proveedor=otro").status === 1, "configurar rechaza un proveedor desconocido");
  fs.writeFileSync(cfgRuta, "{ roto");
  const ccor = cli("configurar", "proveedor=ollama");
  check(ccor.status === 1 && /no es un JSON válido/.test(ccor.stdout) && fs.readFileSync(cfgRuta, "utf8") === "{ roto", "CLI: archivo corrupto → mensaje claro y no lo pisa");
  // aviso por clave heredada en texto plano (sin mostrar la clave)
  fs.writeFileSync(cfgRuta, JSON.stringify({ clave: "HEREDADA-SECRETA", modelo: "m" }));
  const cl2 = repo(); // sin cambios en staging: no se llega a llamar a Gemini
  const envCli = Object.assign({}, process.env, { APPDATA: appdata, GEMINI_API_KEY: "" });
  const sug = spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), "sugerir"], { cwd: cl2.dir, encoding: "utf8", env: Object.assign(envCli, { JUSTICIA_SIN_IA: "" }) });
  check(/sigue en texto plano/.test(sug.stderr) && /GEMINI_API_KEY u Ollama/.test(sug.stderr), "el CLI avisa si la clave sigue en texto plano");
  check(!sug.stderr.includes("HEREDADA-SECRETA") && !sug.stdout.includes("HEREDADA-SECRETA"), "el aviso no muestra la clave");
  const sug2 = spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), "sugerir"], { cwd: cl2.dir, encoding: "utf8", env: Object.assign({}, envCli, { GEMINI_API_KEY: "DE-ENTORNO" }) });
  check(!/sigue en texto plano/.test(sug2.stderr), "con GEMINI_API_KEY no hay aviso");
  fs.rmSync(cl2.dir, { recursive: true, force: true });
  fs.writeFileSync(cfgRuta, "{}");

  // ---------- gancho de verdad con un Ollama simulado en localhost ----------
  let cuerpoRecibido = null;
  const servidor = http.createServer((req, res) => {
    let datos = "";
    req.on("data", (d) => { datos += d; });
    req.on("end", () => { cuerpoRecibido = { url: req.url, cuerpo: JSON.parse(datos) }; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ message: { role: "assistant", content: "feat: mensaje desde Ollama" } })); });
  });
  await new Promise((ok2) => servidor.listen(0, "127.0.0.1", ok2));
  fs.writeFileSync(cfgRuta, JSON.stringify({ proveedor: "ollama", ollamaUrl: "http://127.0.0.1:" + servidor.address().port, ollamaModelo: "prueba:1b" }));
  const q = repo();
  J.instalar(q.dir, false);
  q.escribir("nuevo.js", "const x = 1;\n");
  q.g("add", "-A");
  const envQ = Object.assign({}, process.env, { GIT_EDITOR: "true", APPDATA: appdata, GEMINI_API_KEY: "" });
  await new Promise((ok2, no) => execFile("git", ["commit"], { cwd: q.dir, env: envQ }, (e) => (e ? no(e) : ok2())));
  check(q.g("log", "-1", "--format=%B").trim() === "feat: mensaje desde Ollama", "el gancho usa Ollama: «" + q.g("log", "-1", "--format=%B").trim() + "»");
  check(cuerpoRecibido && cuerpoRecibido.url === "/api/chat" && cuerpoRecibido.cuerpo.model === "prueba:1b" && cuerpoRecibido.cuerpo.think === false, "el gancho llamó a /api/chat con el modelo del JSON");
  await new Promise((ok2) => servidor.close(ok2));

  if (appdataAntes === undefined) delete process.env.APPDATA; else process.env.APPDATA = appdataAntes;
  if (envAntes.k !== undefined) process.env.GEMINI_API_KEY = envAntes.k;
  if (envAntes.p !== undefined) process.env.JUSTICIA_PROVEEDOR = envAntes.p;
  fs.rmSync(appdata, { recursive: true, force: true });

  for (const d of [r, l, h, p, q]) fs.rmSync(d.dir, { recursive: true, force: true });
  // ---------- XXI · El Mundo: estado en la nota del commit ----------
  {
    const m = repo();
    m.escribir("a.js", "const x = 1;\n");
    m.g("add", "-A");
    const arbol = m.g("write-tree").trim();
    const falso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "elmundo-falso-")), "cli.js");
    fs.writeFileSync(falso, "const a=process.argv;const t=a[a.indexOf('--arbol')+1];" +
      "process.stdout.write(JSON.stringify({configurado:true,estado:'verde',linea:'El Mundo: ✅ VERDE — pipeline → develop [árbol '+t.slice(0,7)+']',detalle:['pipeline → develop (dev): VERDE']}));");
    const antes = { cli: process.env.ELMUNDO_CLI, sin: process.env.JUSTICIA_SIN_ELMUNDO };
    process.env.ELMUNDO_CLI = falso;
    const n = J.estadoElMundo(m.dir);
    check(n && n.estado === "verde" && n.linea.includes(arbol.slice(0, 7)), "El Mundo recibe el árbol del índice: " + JSON.stringify(n));
    const msg = path.join(m.dir, ".git", "COMMIT_EDITMSG");
    fs.writeFileSync(msg, "");
    spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), "gancho-mensaje", msg], { cwd: m.dir, env: Object.assign({}, process.env, { JUSTICIA_SIN_IA: "1" }) });
    const texto = fs.readFileSync(msg, "utf8");
    check(/^# 🌍 El Mundo: ✅ VERDE/m.test(texto), "el mensaje sugerido trae el estado de El Mundo como comentario");
    const rev = spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), "revisar"], { cwd: m.dir, encoding: "utf8" });
    check(rev.stderr.includes("🌍 El Mundo: ✅ VERDE") && rev.status === 0, "revisar muestra El Mundo y no bloquea");
    // auditoría 14 dic: un salto de línea en lo que devuelve El Mundo no puede escapar del comentario
    fs.writeFileSync(falso, "process.stdout.write(JSON.stringify({configurado:true,estado:'rojo',linea:'El Mundo: ROJO\\nCo-authored-by: Intruso <i@x>',detalle:['a\\nSigned-off-by: Y <y@x>']}))");
    fs.writeFileSync(msg, "");
    spawnSync(process.execPath, [path.join(__dirname, "..", "nucleo", "justicia.js"), "gancho-mensaje", msg], { cwd: m.dir, env: Object.assign({}, process.env, { JUSTICIA_SIN_IA: "1" }) });
    const inyectado = fs.readFileSync(msg, "utf8").split("\n").filter((l) => /^(Co-authored-by|Signed-off-by)/.test(l));
    check(inyectado.length === 0, "los saltos de línea de El Mundo no salen del comentario: " + JSON.stringify(inyectado));
    process.env.JUSTICIA_SIN_ELMUNDO = "1";
    check(J.estadoElMundo(m.dir) === null, "JUSTICIA_SIN_ELMUNDO=1 lo apaga");
    delete process.env.JUSTICIA_SIN_ELMUNDO;
    fs.writeFileSync(falso, "process.exit(3)");
    check(J.estadoElMundo(m.dir) === null, "si El Mundo falla, no pasa nada");
    fs.writeFileSync(falso, "process.stdout.write(JSON.stringify({configurado:false}))");
    check(J.estadoElMundo(m.dir) === null, "repo sin El Mundo: nada");
    process.env.ELMUNDO_CLI = path.join(os.tmpdir(), "no-existe", "cli.js");
    check(J.estadoElMundo(m.dir) === null, "motor inexistente: nada");
    process.env.ELMUNDO_CLI = "relativo/cli.js";
    check(J.estadoElMundo(m.dir) === null, "ruta relativa: no se usa");
    if (antes.cli === undefined) delete process.env.ELMUNDO_CLI; else process.env.ELMUNDO_CLI = antes.cli;
    if (antes.sin !== undefined) process.env.JUSTICIA_SIN_ELMUNDO = antes.sin;
  }

  console.log("ok=" + ok + " fallos=" + fallos);
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
