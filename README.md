# XI · La Justicia — revisa tu commit

<p align="center"><img src="docs/carta.svg" alt="XI · La Justicia" width="180"></p>

Antes de cada commit, La Justicia revisa **lo que vas a subir** y te **propone el mensaje del commit**. Nunca bloquea: solo avisa.

**Qué revisa** (solo las líneas que agregas y los archivos en *staging*):

| Gravedad | Qué busca |
|---|---|
| ✖ importante | Claves y contraseñas (Google/Gemini, GitHub, AWS, OpenAI, Anthropic, Slack, llaves privadas, `password=` en cadenas de conexión, `api_key = "…"`), archivos `.env`, `credentials.json`, `.jks` / `.keystore`, llaves `.pem`/`.key`, marcas de conflicto `<<<<<<<` |
| ▲ revisar | Carpetas generadas (`build/`, `bin/`, `obj/`, `node_modules/`, `.gradle/`…), binarios (`.apk`, `.exe`, `.dll`, `.zip`…), archivos de más de 5 MB |
| • para saber | `console.log`, `debugger`, `print(`, `Log.d`, `System.out.println`, `Debug.WriteLine`…, y `TODO`/`FIXME` nuevos |

**El mensaje** lo escribe **Gemini** (por defecto) u **Ollama** (local) en formato *Conventional Commits* (`feat(app): agrega …`), en español. Antes de enviar el diff, La Justicia **tapa las claves** que encuentre. Sin motor disponible (sin clave de Gemini, sin cupo gratuito o con Ollama apagado) arma un mensaje con reglas simples.

## Elegir el motor: Gemini u Ollama

| | Gemini (por defecto) | Ollama |
|---|---|---|
| Dónde corre | En la nube de Google | En tu PC: **nada sale de tu equipo** |
| Costo | Gratis con cupo | Gratis |
| Clave | Sí | No |
| Velocidad | Segundos | En CPU puede tardar de 30 a 120 s |

**Usar Ollama:**

1. Instala [Ollama](https://ollama.com) y descarga el modelo: `ollama pull qwen3.5:4b`.
2. Deja la app de Ollama abierta.
3. En VS Code / Kiro: **Ajustes → La Justicia → Proveedor → `ollama`** (`justicia.proveedor`). Opcionales: `justicia.ollamaModelo` (por defecto `qwen3.5:4b`) y `justicia.ollamaUrl` (por defecto `http://localhost:11434`).
4. Para los ganchos de git (Visual Studio, terminal): `node nucleo/justicia.js configurar proveedor=ollama` (también acepta `ollamaModelo=…` y `ollamaUrl=…`).

**Apagar la IA:** `justicia.proveedor = reglas` (o `node nucleo/justicia.js configurar proveedor=reglas`) o la variable de entorno `JUSTICIA_SIN_IA=1`: el mensaje se arma solo con reglas simples y no se llama a ningún motor. En los ganchos de git, Ollama espera como máximo 30 s para no colgar `git commit` (en la extensión espera hasta 180 s).

Por seguridad, `ollamaUrl` solo puede apuntar a **este PC** (`localhost`, `127.0.0.1` o `[::1]`, con `http`). Con otra dirección se rechaza, porque tu código saldría de tu equipo. Si Ollama no responde, verás «abre la app de Ollama» y el mensaje se arma con reglas.

## Dónde se guarda la clave de Gemini

- **VS Code / Kiro:** solo en el **almacén seguro del editor** (*Ctrl+Shift+P → La Justicia: Configurar clave de Gemini*). Ya no se escribe en ningún archivo.
- **Ganchos de git y terminal** (corren fuera del editor y no pueden usar ese almacén): la variable de entorno `GEMINI_API_KEY`, o Ollama.
- Si una versión anterior dejó la clave en `%APPDATA%\Justicia\config.json`, la extensión (0.2.0) la pasa sola al almacén seguro, la quita del archivo y te avisa una vez. Si dejaste una clave antigua en ese archivo y nunca abres el editor, el CLI y los ganchos la siguen usando pero te avisan en cada uso (sin mostrarla) de que sigue en texto plano. Ese archivo ahora solo guarda ajustes sin secretos (`modelo`, `proveedor`, `ollamaUrl`, `ollamaModelo`).

## Con XXI · El Mundo

Si el repositorio usa [El Mundo](https://github.com/el-ermitanho/el-mundo) (validación local antes del push), La Justicia muestra su estado **para lo que está en staging**, como comentario en el mensaje sugerido y en `revisar`:

```
# 🌍 El Mundo: ✅ VERDE — pipeline → develop (dev) [árbol 1a2b3c4]
#    · pipeline → develop (dev): VERDE · 2026-12-14 15:20 UTC
```

Si lo que vas a commitear no es lo que El Mundo validó, dice «SIN VALIDAR». Solo informa: nunca bloquea. El motor se encuentra con `~/.elmundo/motor.json` (lo deja el instalador de El Mundo, 0.3.0 o más nuevo) o con la variable `ELMUNDO_CLI`; `JUSTICIA_SIN_ELMUNDO=1` lo apaga. En la extensión aparece al revisar a pedido (no en cada cambio, para no frenar el editor).

## Dónde funciona

| | Avisos | Mensaje sugerido |
|---|---|---|
| **VS Code** y **Kiro** (extensión) | En **Problemas** y en la barra de estado (⚖ 2) | Botón ⚖ en la vista de Git → lo escribe en la caja del commit |
| **Visual Studio** (ganchos de git) | En **Salida → Control de código fuente - Git** | Herramienta externa que lo copia al portapapeles ([cómo](visual-studio/LEEME.md)) |
| **Terminal**, Android Studio, cualquier otro | En la consola al hacer `git commit` | `git commit` sin `-m` abre el editor con el mensaje ya escrito |

## Instalar (Windows)

1. Necesitas **Node.js** y **git** (`winget install OpenJS.NodeJS.LTS` y `winget install Git.Git`).
2. Doble clic en **`Instalar.bat`**:
   - instala los ganchos de git para **todos tus repositorios**,
   - te pregunta si quieres usar **Ollama** para los ganchos (la clave de Gemini ya no se guarda en archivos: ver arriba),
   - instala la extensión en **VS Code** y **Kiro** si los encuentra.
3. Si no encontró VS Code o Kiro: en el editor, **Extensiones → ··· → Instalar desde VSIX…** → `dist\la-justicia-0.3.0.vsix`.

En la extensión, la clave de Gemini se pone con **Ctrl+Shift+P → La Justicia: Configurar clave de Gemini** (queda cifrada en el editor).

Quitarlo: **`Desinstalar.bat`**.

> Los ganchos globales usan `git config --global core.hooksPath`. Si algún proyecto tuyo usa sus propios ganchos (por ejemplo *husky*), esos dejan de correr mientras La Justicia esté instalada de forma global; en ese caso instálala solo en los repositorios que quieras: `node nucleo\justicia.js instalar` dentro de cada uno.

## Desde la terminal

```text
node nucleo/justicia.js revisar              avisos sobre lo que está en staging
node nucleo/justicia.js sugerir --copiar     mensaje sugerido, copiado al portapapeles
node nucleo/justicia.js instalar [--global]  ganchos en este repositorio (o en todos)
node nucleo/justicia.js configurar proveedor=ollama   guarda ajustes (sin claves)
```

## Código

| Ruta | Qué es |
|---|---|
| `nucleo/justicia.js` | El motor: lee el staging, reglas de aviso, mensaje con Gemini, Ollama o reglas, ganchos. Sin dependencias. |
| `vscode/` | La extensión para VS Code y Kiro. Usa una **copia** del motor: tras tocar `nucleo/justicia.js`, ejecuta `cp nucleo/justicia.js vscode/justicia.js` (en Windows: `copy nucleo\justicia.js vscode\justicia.js`). |
| `visual-studio/LEEME.md` | Cómo usarla en Visual Studio y cómo instalar Visual Studio. |
| `pruebas/justicia.test.js` | Pruebas con repositorios de git reales: `node pruebas/justicia.test.js`. |
| `dist/` | La extensión empaquetada (`.vsix`). |

## Estado

Versión 0.3.0 (14 dic 2026): estado de El Mundo en el mensaje sugerido y en `revisar` (111 comprobaciones). Versión 0.2.0 (6 dic 2026): clave de Gemini solo en almacén seguro y Ollama opcional. Probado: 78 comprobaciones con repositorios de git reales (avisos, mensajes, ganchos con commits de verdad; Gemini y Ollama simulados, incluido un Ollama falso en localhost para el gancho). Falta la prueba en tu PC con Gemini real, Ollama real, VS Code, Kiro y Visual Studio. El paquete `dist/la-justicia-0.3.0.vsix` ya lleva todo lo anterior (también el ícono nuevo).

Ilustraciones propias en estilo duotono · azul noche `#1f2a5c` y durazno `#f4a582`.
