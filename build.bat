@echo off
rem Builds TampaRally.exe with the Visual Studio C++ tools, and bakes assets\world.bin if it is missing.
setlocal
cd /d "%~dp0"
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set VSDIR=%%i
if not defined VSDIR ( echo Visual Studio with the C++ workload is required. & exit /b 1 )
call "%VSDIR%\VC\Auxiliary\Build\vcvars64.bat" >nul
if not exist build\build.ninja ( cmake --preset release -DCMAKE_C_COMPILER=cl -DCMAKE_CXX_COMPILER=cl || exit /b 1 )
cmake --build build || exit /b 1
if exist assets\world.bin goto done

echo Baking the world. This needs Python 3 and Chrome or Edge, and happens once.
if not exist tools\.venv\Scripts\python.exe ( python -m venv tools\.venv || exit /b 1 )
tools\.venv\Scripts\python -m pip install -q --disable-pip-version-check -r tools\bake\requirements.txt || exit /b 1
tools\.venv\Scripts\python tools\bake\bake.py || exit /b 1
echo Ray-tracing ambient occlusion...
start "" /wait TampaRally.exe --cook
if not exist assets\world.bin ( echo Cooking failed, see save\log.txt & exit /b 1 )
:done
echo Built TampaRally.exe
