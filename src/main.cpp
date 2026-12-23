#include "common.h"
#include "race.h"
#include <SDL3/SDL.h>
#include <cstdarg>
#ifdef _WIN32
#include <windows.h>
#endif

static FILE* gLog = nullptr;
static str root() { static str r = [] { const char* b = SDL_GetBasePath(); return str(b ? b : ""); }(); return r; }
str assetPath(const str& rel) { return root() + "assets/" + rel; }
str savePath(const str& rel) { SDL_CreateDirectory((root() + "save").c_str()); return root() + "save/" + rel; }
void logf(const char* f, ...) { char b[2048]; va_list a; va_start(a, f); vsnprintf(b, sizeof b, f, a); va_end(a); printf("%s\n", b); fflush(stdout); if (!gLog) gLog = fopen(savePath("log.txt").c_str(), "w"); if (gLog) { fprintf(gLog, "%s\n", b); fflush(gLog); } }
void fatal(const char* f, ...) { char b[4096]; va_list a; va_start(a, f); vsnprintf(b, sizeof b, f, a); va_end(a); logf("FATAL: %s", b); if (!SDL_getenv("TBR_QUIET")) SDL_ShowSimpleMessageBox(SDL_MESSAGEBOX_ERROR, "Tampa Bay Sundown Rally", b, nullptr); exit(1); }
vec<u8> readFile(const str& p, bool must) { FILE* f = fopen(p.c_str(), "rb"); if (!f) { if (must) fatal("Missing file: %s\nKeep TampaRally.exe next to its assets folder.", p.c_str()); return {}; } _fseeki64(f, 0, SEEK_END); vec<u8> b(size_t(_ftelli64(f))); _fseeki64(f, 0, SEEK_SET); size_t n = b.empty() ? 0 : fread(b.data(), 1, b.size(), f); fclose(f); b.resize(n); return b; }
bool writeFile(const str& p, const void* d, size_t n) { FILE* f = fopen(p.c_str(), "wb"); if (!f) return false; bool ok = fwrite(d, 1, n, f) == n; fclose(f); return ok; }

int gameMain(int argc, char** argv);
int main(int argc, char** argv) {
#ifdef _WIN32
  if (AttachConsole(ATTACH_PARENT_PROCESS) && GetFileType(GetStdHandle(STD_OUTPUT_HANDLE)) != FILE_TYPE_DISK && GetFileType(GetStdHandle(STD_OUTPUT_HANDLE)) != FILE_TYPE_PIPE) { freopen("CONOUT$", "w", stdout); }
#endif
  installCrashHandler();
  auto has = [&](const char* k) { for (int i = 1; i < argc; i++) if (!strcmp(argv[i], k)) return true; return false; };
  if (has("--cook")) { cookWorld(assetPath("world.pak"), assetPath("world.bin")); return 0; }
  if (has("--simulate")) { static World w; if (!loadWorld(w, assetPath("world.bin"))) fatal("assets/world.bin is missing"); Track t; t.init(w.track); return simulateReport(t) ? 0 : 1; }
  return gameMain(argc, argv);
}
