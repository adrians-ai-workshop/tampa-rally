#include "common.h"
/* On a crash, write the faulting module and call stack to save/log.txt. Function names appear when the .pdb is next to the exe. */
#ifdef _WIN32
#include <windows.h>
#include <dbghelp.h>
static LONG WINAPI onCrash(EXCEPTION_POINTERS* e) {
  static LONG once = 0; if (InterlockedExchange(&once, 1)) return EXCEPTION_EXECUTE_HANDLER;
  HANDLE p = GetCurrentProcess(); SymSetOptions(SYMOPT_LOAD_LINES | SYMOPT_UNDNAME); SymInitialize(p, nullptr, TRUE); auto* r = e->ExceptionRecord;
  logf("CRASH: exception 0x%08lX, %s address %p, thread %lu", r->ExceptionCode, r->NumberParameters > 1 ? (r->ExceptionInformation[0] ? "writing" : "reading") : "at", r->NumberParameters > 1 ? (void*)r->ExceptionInformation[1] : r->ExceptionAddress, GetCurrentThreadId());
  CONTEXT c = *e->ContextRecord; STACKFRAME64 f{}; f.AddrPC.Offset = c.Rip; f.AddrFrame.Offset = c.Rbp; f.AddrStack.Offset = c.Rsp; f.AddrPC.Mode = f.AddrFrame.Mode = f.AddrStack.Mode = AddrModeFlat;
  for (int i = 0; i < 24 && StackWalk64(IMAGE_FILE_MACHINE_AMD64, p, GetCurrentThread(), &f, &c, nullptr, SymFunctionTableAccess64, SymGetModuleBase64, nullptr) && f.AddrPC.Offset; i++) {
    DWORD64 a = f.AddrPC.Offset, base = SymGetModuleBase64(p, a), off = 0; char mod[MAX_PATH] = "?"; if (base) GetModuleFileNameA((HMODULE)base, mod, MAX_PATH); const char* m = strrchr(mod, '\\'); alignas(SYMBOL_INFO) char sb[sizeof(SYMBOL_INFO) + 256]{}; auto* s = (SYMBOL_INFO*)sb; s->SizeOfStruct = sizeof(SYMBOL_INFO); s->MaxNameLen = 255; bool ok = SymFromAddr(p, a, &off, s); IMAGEHLP_LINE64 l{sizeof(l)}; DWORD d = 0; bool ln = SymGetLineFromAddr64(p, a, &d, &l);
    logf("  %-24s +0x%llx  %s %s:%lu", m ? m + 1 : mod, a - base, ok ? s->Name : "", ln ? l.FileName : "", ln ? l.LineNumber : 0); }
  return EXCEPTION_EXECUTE_HANDLER;
}
void installCrashHandler() { SetUnhandledExceptionFilter(onCrash); }
#else
void installCrashHandler() {}
#endif
