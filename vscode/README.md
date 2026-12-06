# XI · La Justicia — revisa tu commit

Botón **⚖** en la vista de Git (Control de código fuente):

1. **Revisa lo que vas a subir** (lo que está en *staging*) y deja los avisos en **Problemas**: claves y contraseñas, archivos `.env` o de credenciales, `console.log` / `print` / `Log.d` olvidados, marcas de conflicto, binarios, carpetas generadas (`build/`, `node_modules/`…) y archivos grandes.
2. **Escribe el mensaje del commit** en la caja, con formato *Conventional Commits* (`feat(app): …`), usando **Gemini** (por defecto) u **Ollama** (local, gratis, nada sale de tu PC). Sin motor disponible, arma uno con reglas simples.

Nunca bloquea el commit: solo avisa. Antes de enviar el diff a Gemini, tapa las claves que encuentre.

Comandos (Ctrl+Shift+P → «La Justicia»): *Revisar y sugerir mensaje*, *Solo revisar*, *Configurar clave de Gemini* (se guarda cifrada) e *Instalar ganchos de git* (para que también funcione desde Visual Studio y la terminal).

**Ollama:** instala el modelo con `ollama pull qwen3.5:4b`, deja la app abierta y pon `justicia.proveedor` en `ollama`. `reglas` apaga la IA (también `JUSTICIA_SIN_IA=1`). Ajustes opcionales: `justicia.ollamaModelo` y `justicia.ollamaUrl` (solo se permite este PC: `localhost`, `127.0.0.1` o `[::1]`). En CPU puede tardar de 30 a 120 s.

**Clave de Gemini:** vive solo en el almacén seguro del editor. Si una versión anterior la dejó en `%APPDATA%\Justicia\config.json`, se mueve sola y se borra de ese archivo.

Funciona en VS Code y en Kiro.
