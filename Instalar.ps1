# XI · La Justicia — instalación en Windows.
#   1. Revisa que estén Node.js y git.
#   2. Instala los ganchos de git para TODOS tus repositorios (sirven en Visual Studio, Android Studio y la terminal).
#   3. Te deja elegir Ollama (local) para los ganchos. La clave de Gemini ya no se guarda en archivos.
#   4. Instala la extensión en VS Code y en Kiro si están.
# Para quitarlo todo: Desinstalar.bat.

$ErrorActionPreference = "Stop"
$motor = Join-Path $PSScriptRoot "nucleo\justicia.js"
$vsix = Get-ChildItem (Join-Path $PSScriptRoot "dist") -Filter "*.vsix" | Sort-Object Name | Select-Object -Last 1

Write-Host "XI · La Justicia" -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Falta Node.js. Instálalo con:  winget install OpenJS.NodeJS.LTS   y vuelve a ejecutar Instalar.bat." -ForegroundColor Red
    exit 1
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Falta git. Instálalo con:  winget install Git.Git   y vuelve a ejecutar Instalar.bat." -ForegroundColor Red
    exit 1
}
Write-Host ("Node " + (node --version) + " y " + (git --version) + " encontrados.")

# 1) ganchos para todos los repositorios
$anterior = git config --global core.hooksPath
if ($anterior -and -not ($anterior -like "*justicia*")) {
    Write-Host "Ojo: ya tenías core.hooksPath = $anterior. Se reemplaza por los ganchos de La Justicia." -ForegroundColor Yellow
}
node $motor instalar --global

# 2) motor del mensaje para los ganchos (fuera del editor no hay almacén seguro para la clave)
$config = Join-Path $env:APPDATA "Justicia\config.json"
if (-not $env:GEMINI_API_KEY -and -not (Test-Path $config)) {
    Write-Host ""
    Write-Host "Los ganchos de git pueden escribir el mensaje con Ollama (local, gratis, nada sale de tu PC)."
    Write-Host "Necesitas la app de Ollama y el modelo:  ollama pull qwen3.5:4b"
    $r = Read-Host "¿Usar Ollama para los ganchos? (s/N)"
    if ($r -match '^[sSyY]') { node $motor configurar proveedor=ollama }
    else { Write-Host "Sin Ollama, los ganchos usan Gemini si defines la variable de entorno GEMINI_API_KEY; si no, reglas simples. La clave en la extensión se guarda cifrada (Ctrl+Shift+P → La Justicia: Configurar clave de Gemini)." }
}

# 3) extensión para VS Code y Kiro
foreach ($editor in @("code", "kiro")) {
    if (Get-Command $editor -ErrorAction SilentlyContinue) {
        if ($vsix) {
            & $editor --install-extension $vsix.FullName --force | Out-Null
            Write-Host "Extensión instalada en $editor."
        }
    } else {
        Write-Host "No encontré '$editor' en la terminal (si lo tienes: Extensiones → ··· → Instalar desde VSIX → $($vsix.FullName))."
    }
}

Write-Host ""
Write-Host "Listo. En VS Code / Kiro usa el botón de la balanza en la vista de Git." -ForegroundColor Green
Write-Host "En Visual Studio: lee visual-studio\LEEME.md para agregar el botón «La Justicia: sugerir mensaje»."
