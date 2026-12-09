/*
 * Orca Prism Suite — Native Windowless Win32 GUI Launcher (OrcaPrism.exe)
 * Compiled with -mwindows (MinGW) or /SUBSYSTEM:WINDOWS (MSVC) for zero console flash.
 * Discovers Node.js >= 22 or falls back to Orca.exe with ELECTRON_RUN_AS_NODE=1,
 * prompts via native GetOpenFileNameW if Orca.exe is in a custom location,
 * and invokes bin/orca-prism.mjs win-launch hidden (CREATE_NO_WINDOW).
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#define WIN32_LEAN_AND_MEAN

#include <windows.h>
#include <commdlg.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#define MAX_WPATH 4096
#define MAX_CMD_LEN 32768

static BOOL FileExistsW(const wchar_t *path) {
  if (!path || !path[0]) return FALSE;
  DWORD attr = GetFileAttributesW(path);
  return attr != INVALID_FILE_ATTRIBUTES && (attr & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

static BOOL DirExistsW(const wchar_t *path) {
  if (!path || !path[0]) return FALSE;
  DWORD attr = GetFileAttributesW(path);
  return attr != INVALID_FILE_ATTRIBUTES && (attr & FILE_ATTRIBUTE_DIRECTORY) != 0;
}

static void TrimQuotesAndIconIndexW(wchar_t *s) {
  if (!s) return;
  size_t len = wcslen(s);
  while (len > 0 && (s[len - 1] == L' ' || s[len - 1] == L'\t' || s[len - 1] == L'"')) {
    s[--len] = L'\0';
  }
  wchar_t *start = s;
  while (*start == L' ' || *start == L'\t' || *start == L'"') {
    start++;
  }
  if (start != s) {
    memmove(s, start, (wcslen(start) + 1) * sizeof(wchar_t));
  }
  wchar_t *comma = wcsrchr(s, L',');
  if (comma && comma[1] != L'\0') {
    BOOL digitsOnly = TRUE;
    for (const wchar_t *p = comma + 1; *p; p++) {
      if (*p != L'-' && (*p < L'0' || *p > L'9')) {
        digitsOnly = FALSE;
        break;
      }
    }
    if (digitsOnly) *comma = L'\0';
  }
  len = wcslen(s);
  while (len > 0 && (s[len - 1] == L' ' || s[len - 1] == L'"')) {
    s[--len] = L'\0';
  }
}

static BOOL EndsWithInsensitiveW(const wchar_t *str, const wchar_t *suffix) {
  if (!str || !suffix) return FALSE;
  size_t slen = wcslen(str);
  size_t xlen = wcslen(suffix);
  if (slen < xlen) return FALSE;
  return _wcsicmp(str + slen - xlen, suffix) == 0;
}

static BOOL JoinPathW(wchar_t *out, size_t cap, const wchar_t *base, const wchar_t *rel) {
  if (!base || !base[0] || !rel) return FALSE;
  size_t blen = wcslen(base);
  BOOL hasSlash = (base[blen - 1] == L'\\' || base[blen - 1] == L'/');
  int n = swprintf(out, cap, hasSlash ? L"%ls%ls" : L"%ls\\%ls", base, rel);
  return n > 0 && (size_t)n < cap;
}

static void AppendQuotedArgW(wchar_t *cmd, size_t cap, const wchar_t *arg) {
  size_t cur = wcslen(cmd);
  if (cur > 0 && cur + 1 < cap) {
    cmd[cur++] = L' ';
    cmd[cur] = L'\0';
  }
  if (cur + 2 >= cap) return;
  cmd[cur++] = L'"';

  size_t bsCount = 0;
  for (const wchar_t *p = arg; *p; p++) {
    if (*p == L'\\') {
      bsCount++;
    } else if (*p == L'"') {
      for (size_t k = 0; k < bsCount * 2 + 1 && cur + 2 < cap; k++) {
        cmd[cur++] = L'\\';
      }
      if (cur + 2 < cap) cmd[cur++] = L'"';
      bsCount = 0;
    } else {
      for (size_t k = 0; k < bsCount && cur + 2 < cap; k++) {
        cmd[cur++] = L'\\';
      }
      bsCount = 0;
      if (cur + 2 < cap) cmd[cur++] = *p;
    }
  }
  for (size_t k = 0; k < bsCount * 2 && cur + 2 < cap; k++) {
    cmd[cur++] = L'\\';
  }
  if (cur + 1 < cap) cmd[cur++] = L'"';
  cmd[cur] = L'\0';
}

static BOOL RunHiddenProcessW(const wchar_t *exePath, wchar_t *cmdLine, BOOL useElectronAsNode, DWORD timeoutMs, DWORD *outExitCode) {
  wchar_t prevVal[32];
  BOOL hadPrev = GetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", prevVal, 32) > 0;
  if (useElectronAsNode) {
    SetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", L"1");
  } else {
    SetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", NULL);
  }

  STARTUPINFOW si;
  PROCESS_INFORMATION pi;
  ZeroMemory(&si, sizeof(si));
  ZeroMemory(&pi, sizeof(pi));
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESHOWWINDOW;
  si.wShowWindow = SW_HIDE;

  BOOL ok = CreateProcessW(
      exePath,
      cmdLine,
      NULL,
      NULL,
      FALSE,
      CREATE_NO_WINDOW,
      NULL,
      NULL,
      &si,
      &pi);

  if (hadPrev) {
    SetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", prevVal);
  } else {
    SetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", NULL);
  }

  if (!ok) return FALSE;

  WaitForSingleObject(pi.hProcess, timeoutMs);
  DWORD code = 1;
  GetExitCodeProcess(pi.hProcess, &code);
  CloseHandle(pi.hThread);
  CloseHandle(pi.hProcess);
  if (outExitCode) *outExitCode = code;
  return TRUE;
}

static BOOL CheckJsRuntimeW(const wchar_t *binPath, BOOL useElectronAsNode) {
  if (!FileExistsW(binPath)) return FALSE;
  wchar_t cmd[MAX_CMD_LEN];
  cmd[0] = L'\0';
  AppendQuotedArgW(cmd, MAX_CMD_LEN, binPath);
  AppendQuotedArgW(cmd, MAX_CMD_LEN, L"-e");
  AppendQuotedArgW(cmd, MAX_CMD_LEN, L"process.exit(typeof WebSocket==='function'&&typeof fetch==='function'?0:1)");
  DWORD exitCode = 1;
  if (!RunHiddenProcessW(binPath, cmd, useElectronAsNode, 8000, &exitCode)) {
    return FALSE;
  }
  return exitCode == 0;
}

static BOOL ReadConfigOrcaExePathW(const wchar_t *appSupportDir, wchar_t *outPath, size_t cap) {
  wchar_t cfgPath[MAX_WPATH];
  if (!JoinPathW(cfgPath, MAX_WPATH, appSupportDir, L"config.json")) return FALSE;
  HANDLE h = CreateFileW(cfgPath, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
  if (h == INVALID_HANDLE_VALUE) return FALSE;

  char buf[65536];
  DWORD readBytes = 0;
  BOOL ok = ReadFile(h, buf, sizeof(buf) - 1, &readBytes, NULL);
  CloseHandle(h);
  if (!ok || readBytes == 0) return FALSE;
  buf[readBytes] = '\0';

  const char *key = strstr(buf, "\"orcaExePath\"");
  if (!key) return FALSE;
  const char *colon = strchr(key + 13, ':');
  if (!colon) return FALSE;
  const char *q1 = strchr(colon, '"');
  if (!q1) return FALSE;
  q1++;

  char rawUtf8[MAX_WPATH * 3];
  size_t outIdx = 0;
  for (const char *p = q1; *p && outIdx + 1 < sizeof(rawUtf8); p++) {
    if (*p == '"' && (p == q1 || *(p - 1) != '\\')) break;
    if (*p == '\\' && *(p + 1) == '\\') {
      rawUtf8[outIdx++] = '\\';
      p++;
    } else if (*p == '\\' && *(p + 1) == '/') {
      rawUtf8[outIdx++] = '/';
      p++;
    } else {
      rawUtf8[outIdx++] = *p;
    }
  }
  rawUtf8[outIdx] = '\0';
  if (outIdx == 0) return FALSE;

  int wlen = MultiByteToWideChar(CP_UTF8, 0, rawUtf8, -1, outPath, (int)cap);
  return wlen > 0 && FileExistsW(outPath) && !EndsWithInsensitiveW(outPath, L"OrcaPrism.exe");
}

static BOOL SearchUninstallKeyForOrcaW(HKEY rootKey, const wchar_t *subKeyPath, wchar_t *outPath, size_t cap) {
  HKEY hUninstall = NULL;
  if (RegOpenKeyExW(rootKey, subKeyPath, 0, KEY_READ, &hUninstall) != ERROR_SUCCESS) return FALSE;

  wchar_t subName[256];
  DWORD idx = 0;
  BOOL found = FALSE;
  while (!found) {
    DWORD subLen = 256;
    if (RegEnumKeyExW(hUninstall, idx++, subName, &subLen, NULL, NULL, NULL, NULL) != ERROR_SUCCESS) break;
    HKEY hApp = NULL;
    if (RegOpenKeyExW(hUninstall, subName, 0, KEY_READ, &hApp) != ERROR_SUCCESS) continue;

    wchar_t dispName[512];
    DWORD dispSize = sizeof(dispName);
    DWORD type = 0;
    if (RegQueryValueExW(hApp, L"DisplayName", NULL, &type, (LPBYTE)dispName, &dispSize) == ERROR_SUCCESS &&
        (type == REG_SZ || type == REG_EXPAND_SZ)) {
      if (_wcsicmp(dispName, L"Orca") == 0 ||
          (_wcsnicmp(dispName, L"Orca ", 5) == 0 && wcsstr(dispName, L"Prism") == NULL)) {
        wchar_t val[MAX_WPATH];
        DWORD valSize = sizeof(val);
        if (RegQueryValueExW(hApp, L"InstallLocation", NULL, &type, (LPBYTE)val, &valSize) == ERROR_SUCCESS &&
            (type == REG_SZ || type == REG_EXPAND_SZ)) {
          TrimQuotesAndIconIndexW(val);
          wchar_t cand[MAX_WPATH];
          if (JoinPathW(cand, MAX_WPATH, val, L"Orca.exe") && FileExistsW(cand)) {
            wcsncpy(outPath, cand, cap - 1);
            outPath[cap - 1] = L'\0';
            found = TRUE;
          }
        }
        if (!found) {
          valSize = sizeof(val);
          if (RegQueryValueExW(hApp, L"DisplayIcon", NULL, &type, (LPBYTE)val, &valSize) == ERROR_SUCCESS &&
              (type == REG_SZ || type == REG_EXPAND_SZ)) {
            TrimQuotesAndIconIndexW(val);
            if (EndsWithInsensitiveW(val, L"Orca.exe") && FileExistsW(val)) {
              wcsncpy(outPath, val, cap - 1);
              outPath[cap - 1] = L'\0';
              found = TRUE;
            }
          }
        }
      }
    }
    RegCloseKey(hApp);
  }
  RegCloseKey(hUninstall);
  return found;
}

static BOOL DiscoverOrcaExeW(const wchar_t *explicitOrca, const wchar_t *appSupportDir, wchar_t *outPath, size_t cap) {
  if (explicitOrca && explicitOrca[0] && FileExistsW(explicitOrca) && !EndsWithInsensitiveW(explicitOrca, L"OrcaPrism.exe")) {
    wcsncpy(outPath, explicitOrca, cap - 1);
    outPath[cap - 1] = L'\0';
    return TRUE;
  }

  const wchar_t *envVars[] = { L"ORCA_APP_EXE", L"ORCA_PRISM_TARGET_APP" };
  for (int i = 0; i < 2; i++) {
    wchar_t buf[MAX_WPATH];
    if (GetEnvironmentVariableW(envVars[i], buf, MAX_WPATH) > 0) {
      TrimQuotesAndIconIndexW(buf);
      if (FileExistsW(buf) && EndsWithInsensitiveW(buf, L".exe") && !EndsWithInsensitiveW(buf, L"OrcaPrism.exe")) {
        wcsncpy(outPath, buf, cap - 1);
        outPath[cap - 1] = L'\0';
        return TRUE;
      }
      wchar_t sub[MAX_WPATH];
      if (JoinPathW(sub, MAX_WPATH, buf, L"Orca.exe") && FileExistsW(sub)) {
        wcsncpy(outPath, sub, cap - 1);
        outPath[cap - 1] = L'\0';
        return TRUE;
      }
    }
  }

  if (appSupportDir && ReadConfigOrcaExePathW(appSupportDir, outPath, cap)) {
    return TRUE;
  }

  wchar_t localAppData[MAX_WPATH] = L"";
  wchar_t programFiles[MAX_WPATH] = L"";
  wchar_t programFilesX86[MAX_WPATH] = L"";
  GetEnvironmentVariableW(L"LOCALAPPDATA", localAppData, MAX_WPATH);
  GetEnvironmentVariableW(L"ProgramFiles", programFiles, MAX_WPATH);
  GetEnvironmentVariableW(L"ProgramFiles(x86)", programFilesX86, MAX_WPATH);

  wchar_t cand[MAX_WPATH];
  if (localAppData[0]) {
    if (JoinPathW(cand, MAX_WPATH, localAppData, L"Programs\\Orca\\Orca.exe") && FileExistsW(cand)) {
      wcsncpy(outPath, cand, cap - 1);
      outPath[cap - 1] = L'\0';
      return TRUE;
    }
    if (JoinPathW(cand, MAX_WPATH, localAppData, L"Orca\\Orca.exe") && FileExistsW(cand)) {
      wcsncpy(outPath, cand, cap - 1);
      outPath[cap - 1] = L'\0';
      return TRUE;
    }
    // Check Squirrel app-* directories (pick highest lexicographical name)
    wchar_t squirrelGlob[MAX_WPATH];
    if (JoinPathW(squirrelGlob, MAX_WPATH, localAppData, L"Orca\\app-*")) {
      WIN32_FIND_DATAW fd;
      HANDLE hFind = FindFirstFileW(squirrelGlob, &fd);
      if (hFind != INVALID_HANDLE_VALUE) {
        wchar_t bestExe[MAX_WPATH] = L"";
        wchar_t bestDir[MAX_PATH] = L"";
        do {
          if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
            wchar_t tryDir[MAX_WPATH];
            wchar_t tryExe[MAX_WPATH];
            if (JoinPathW(tryDir, MAX_WPATH, localAppData, L"Orca") &&
                JoinPathW(tryExe, MAX_WPATH, tryDir, fd.cFileName) &&
                JoinPathW(cand, MAX_WPATH, tryExe, L"Orca.exe") &&
                FileExistsW(cand)) {
              if (!bestDir[0] || wcscmp(fd.cFileName, bestDir) > 0) {
                wcsncpy(bestDir, fd.cFileName, MAX_PATH - 1);
                bestDir[MAX_PATH - 1] = L'\0';
                wcsncpy(bestExe, cand, MAX_WPATH - 1);
                bestExe[MAX_WPATH - 1] = L'\0';
              }
            }
          }
        } while (FindNextFileW(hFind, &fd));
        FindClose(hFind);
        if (bestExe[0]) {
          wcsncpy(outPath, bestExe, cap - 1);
          outPath[cap - 1] = L'\0';
          return TRUE;
        }
      }
    }
  }

  if (programFiles[0] && JoinPathW(cand, MAX_WPATH, programFiles, L"Orca\\Orca.exe") && FileExistsW(cand)) {
    wcsncpy(outPath, cand, cap - 1);
    outPath[cap - 1] = L'\0';
    return TRUE;
  }
  if (programFilesX86[0] && JoinPathW(cand, MAX_WPATH, programFilesX86, L"Orca\\Orca.exe") && FileExistsW(cand)) {
    wcsncpy(outPath, cand, cap - 1);
    outPath[cap - 1] = L'\0';
    return TRUE;
  }

  if (SearchUninstallKeyForOrcaW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", outPath, cap)) return TRUE;
  if (SearchUninstallKeyForOrcaW(HKEY_LOCAL_MACHINE, L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", outPath, cap)) return TRUE;
  if (SearchUninstallKeyForOrcaW(HKEY_LOCAL_MACHINE, L"Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall", outPath, cap)) return TRUE;

  return FALSE;
}

static BOOL PromptSelectOrcaExeW(wchar_t *outPath, size_t cap) {
  OPENFILENAMEW ofn;
  ZeroMemory(&ofn, sizeof(ofn));
  outPath[0] = L'\0';
  ofn.lStructSize = sizeof(ofn);
  ofn.lpstrFilter = L"Orca Executable (Orca.exe)\0Orca.exe\0Executables (*.exe)\0*.exe\0All Files (*.*)\0*.*\0";
  ofn.lpstrFile = outPath;
  ofn.nMaxFile = (DWORD)cap;
  ofn.lpstrTitle = L"Select Orca.exe";
  ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY;
  return GetOpenFileNameW(&ofn);
}

static BOOL DiscoverNodeExeW(wchar_t *outPath, size_t cap) {
  wchar_t skipBuf[32] = L"";
  if (GetEnvironmentVariableW(L"ORCA_PRISM_SKIP_SYSTEM_NODE", skipBuf, 32) > 0 && wcscmp(skipBuf, L"1") == 0) {
    return FALSE;
  }

  wchar_t cand[MAX_WPATH];
  if (GetEnvironmentVariableW(L"ORCA_PRISM_NODE_BIN", cand, MAX_WPATH) > 0) {
    TrimQuotesAndIconIndexW(cand);
    if (CheckJsRuntimeW(cand, FALSE)) {
      wcsncpy(outPath, cand, cap - 1);
      outPath[cap - 1] = L'\0';
      return TRUE;
    }
  }

  if (SearchPathW(NULL, L"node.exe", NULL, MAX_WPATH, cand, NULL) > 0) {
    if (CheckJsRuntimeW(cand, FALSE)) {
      wcsncpy(outPath, cand, cap - 1);
      outPath[cap - 1] = L'\0';
      return TRUE;
    }
  }

  wchar_t programFiles[MAX_WPATH] = L"";
  wchar_t localAppData[MAX_WPATH] = L"";
  GetEnvironmentVariableW(L"ProgramFiles", programFiles, MAX_WPATH);
  GetEnvironmentVariableW(L"LOCALAPPDATA", localAppData, MAX_WPATH);

  if (programFiles[0] && JoinPathW(cand, MAX_WPATH, programFiles, L"nodejs\\node.exe") && CheckJsRuntimeW(cand, FALSE)) {
    wcsncpy(outPath, cand, cap - 1);
    outPath[cap - 1] = L'\0';
    return TRUE;
  }
  if (localAppData[0] && JoinPathW(cand, MAX_WPATH, localAppData, L"Programs\\nodejs\\node.exe") && CheckJsRuntimeW(cand, FALSE)) {
    wcsncpy(outPath, cand, cap - 1);
    outPath[cap - 1] = L'\0';
    return TRUE;
  }
  return FALSE;
}

int WINAPI WinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPSTR lpCmdLine, int nCmdShow) {
  (void)hInstance;
  (void)hPrevInstance;
  (void)lpCmdLine;
  (void)nCmdShow;

  SetEnvironmentVariableW(L"ELECTRON_RUN_AS_NODE", NULL);

  wchar_t exePath[MAX_WPATH];
  DWORD modLen = GetModuleFileNameW(NULL, exePath, MAX_WPATH);
  if (modLen == 0 || modLen >= MAX_WPATH) {
    MessageBoxW(NULL, L"Failed to resolve OrcaPrism.exe directory.", L"Orca Prism", MB_OK | MB_ICONERROR);
    return 1;
  }

  wchar_t exeDir[MAX_WPATH];
  wcsncpy(exeDir, exePath, MAX_WPATH - 1);
  exeDir[MAX_WPATH - 1] = L'\0';
  wchar_t *lastSlash = wcsrchr(exeDir, L'\\');
  if (!lastSlash) lastSlash = wcsrchr(exeDir, L'/');
  if (!lastSlash) {
    MessageBoxW(NULL, L"Invalid OrcaPrism.exe path.", L"Orca Prism", MB_OK | MB_ICONERROR);
    return 1;
  }
  *lastSlash = L'\0';

  BOOL daemonOnly = FALSE;
  wchar_t explicitOrca[MAX_WPATH] = L"";
  int argc = 0;
  LPWSTR *argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  if (argv) {
    for (int i = 1; i < argc; i++) {
      if (_wcsicmp(argv[i], L"--daemon-only") == 0) {
        daemonOnly = TRUE;
      } else if (_wcsicmp(argv[i], L"--orca-exe") == 0 && i + 1 < argc) {
        wcsncpy(explicitOrca, argv[++i], MAX_WPATH - 1);
        explicitOrca[MAX_WPATH - 1] = L'\0';
      }
    }
    LocalFree(argv);
  }

  wchar_t appSupportDir[MAX_WPATH] = L"";
  if (GetEnvironmentVariableW(L"ORCA_PRISM_APP_SUPPORT", appSupportDir, MAX_WPATH) == 0) {
    wchar_t appData[MAX_WPATH] = L"";
    if (GetEnvironmentVariableW(L"APPDATA", appData, MAX_WPATH) > 0) {
      JoinPathW(appSupportDir, MAX_WPATH, appData, L"orca-prism");
    }
  }

  wchar_t embeddedRuntimeDir[MAX_WPATH] = L"";
  wchar_t embeddedCli[MAX_WPATH] = L"";
  wchar_t supportCli[MAX_WPATH] = L"";
  JoinPathW(embeddedRuntimeDir, MAX_WPATH, exeDir, L"runtime");
  JoinPathW(embeddedCli, MAX_WPATH, embeddedRuntimeDir, L"bin\\orca-prism.mjs");
  if (appSupportDir[0]) {
    JoinPathW(supportCli, MAX_WPATH, appSupportDir, L"bin\\orca-prism.mjs");
  }

  const wchar_t *cliEntry = NULL;
  BOOL hasEmbedded = FileExistsW(embeddedCli);
  if (hasEmbedded) {
    cliEntry = embeddedCli;
  } else if (FileExistsW(supportCli)) {
    cliEntry = supportCli;
  } else {
    if (!daemonOnly) {
      MessageBoxW(
          NULL,
          L"Orca Prism runtime files were not found.\n\nPlease reinstall Orca Prism using Orca-Prism-Windows-Setup.exe.",
          L"Orca Prism",
          MB_OK | MB_ICONERROR);
    }
    return 1;
  }

  wchar_t orcaExe[MAX_WPATH] = L"";
  wchar_t pickedOrca[MAX_WPATH] = L"";
  BOOL foundOrca = DiscoverOrcaExeW(explicitOrca, appSupportDir[0] ? appSupportDir : NULL, orcaExe, MAX_WPATH);
  if (!foundOrca && !daemonOnly) {
    if (PromptSelectOrcaExeW(pickedOrca, MAX_WPATH) && FileExistsW(pickedOrca) && !EndsWithInsensitiveW(pickedOrca, L"OrcaPrism.exe")) {
      wcsncpy(orcaExe, pickedOrca, MAX_WPATH - 1);
      orcaExe[MAX_WPATH - 1] = L'\0';
      foundOrca = TRUE;
    } else {
      MessageBoxW(
          NULL,
          L"Orca.exe was not found.\n\nPlease install Orca first, or re-open Orca Prism and select Orca.exe.",
          L"Orca Prism",
          MB_OK | MB_ICONWARNING);
      return 1;
    }
  }

  wchar_t jsRuntime[MAX_WPATH] = L"";
  BOOL useElectronFallback = FALSE;
  if (!DiscoverNodeExeW(jsRuntime, MAX_WPATH)) {
    if (foundOrca && CheckJsRuntimeW(orcaExe, TRUE)) {
      wcsncpy(jsRuntime, orcaExe, MAX_WPATH - 1);
      jsRuntime[MAX_WPATH - 1] = L'\0';
      useElectronFallback = TRUE;
    } else {
      if (!daemonOnly) {
        MessageBoxW(
            NULL,
            L"No compatible Node.js (>= 22) runtime was found, and Orca.exe built-in Electron fallback failed.\n\nPlease install Node.js 22+ or verify your Orca.exe installation.",
            L"Orca Prism",
            MB_OK | MB_ICONERROR);
      }
      return 1;
    }
  }

  wchar_t cmdLine[MAX_CMD_LEN];
  cmdLine[0] = L'\0';
  AppendQuotedArgW(cmdLine, MAX_CMD_LEN, jsRuntime);
  AppendQuotedArgW(cmdLine, MAX_CMD_LEN, cliEntry);
  AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"win-launch");
  AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"--app-dir");
  AppendQuotedArgW(cmdLine, MAX_CMD_LEN, exeDir);
  if (hasEmbedded && DirExistsW(embeddedRuntimeDir)) {
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"--embedded-runtime");
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, embeddedRuntimeDir);
  }
  if (daemonOnly) {
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"--daemon-only");
  }
  if (pickedOrca[0]) {
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"--orca-exe");
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, pickedOrca);
  } else if (explicitOrca[0]) {
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, L"--orca-exe");
    AppendQuotedArgW(cmdLine, MAX_CMD_LEN, explicitOrca);
  }

  DWORD childExit = 1;
  BOOL launched = RunHiddenProcessW(jsRuntime, cmdLine, useElectronFallback, 30000, &childExit);
  if (!launched || childExit != 0) {
    if (!daemonOnly) {
      MessageBoxW(
          NULL,
          L"Orca Prism failed to launch.\n\nCheck %APPDATA%\\orca-prism\\daemon.log for details.",
          L"Orca Prism",
          MB_OK | MB_ICONERROR);
    }
    return 1;
  }

  return 0;
}
