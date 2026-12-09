/*
 * Orca Prism Suite — Native Universal Mach-O Wrapper Launcher
 * Resolves <bundle>/Contents/Resources/launch.sh via _NSGetExecutablePath,
 * strips ELECTRON_RUN_AS_NODE and Finder -psn_* arguments, and execs /bin/sh.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char **argv) {
  unsetenv("ELECTRON_RUN_AS_NODE");

  uint32_t buf_size = PATH_MAX;
  char *exe_buf = malloc(buf_size);
  if (!exe_buf) {
    perror("Orca Prism launcher: malloc");
    return 1;
  }

  if (_NSGetExecutablePath(exe_buf, &buf_size) != 0) {
    char *resized = realloc(exe_buf, buf_size);
    if (!resized) {
      free(exe_buf);
      perror("Orca Prism launcher: realloc");
      return 1;
    }
    exe_buf = resized;
    if (_NSGetExecutablePath(exe_buf, &buf_size) != 0) {
      free(exe_buf);
      fprintf(stderr, "Orca Prism launcher: failed to resolve executable path\n");
      return 1;
    }
  }

  char contents_dir[PATH_MAX];
  if (!realpath(exe_buf, contents_dir)) {
    perror("Orca Prism launcher: realpath");
    free(exe_buf);
    return 1;
  }
  free(exe_buf);

  for (int i = 0; i < 2; i++) {
    char *slash = strrchr(contents_dir, '/');
    if (!slash) {
      fprintf(stderr, "Orca Prism launcher: invalid bundle executable path\n");
      return 1;
    }
    *slash = '\0';
  }

  char script_path[PATH_MAX];
  int written = snprintf(script_path, sizeof(script_path), "%s/Resources/launch.sh", contents_dir);
  if (written < 0 || (size_t)written >= sizeof(script_path)) {
    fprintf(stderr, "Orca Prism launcher: launch script path too long\n");
    return 1;
  }

  if (access(script_path, R_OK) != 0) {
    fprintf(stderr, "Orca Prism launcher: missing readable launch script at %s\n", script_path);
    return 1;
  }

  char **new_argv = calloc((size_t)argc + 2, sizeof(char *));
  if (!new_argv) {
    perror("Orca Prism launcher: calloc");
    return 1;
  }

  int out = 0;
  new_argv[out++] = "/bin/sh";
  new_argv[out++] = script_path;
  for (int i = 1; i < argc; i++) {
    if (strncmp(argv[i], "-psn_", 5) == 0) {
      continue;
    }
    new_argv[out++] = argv[i];
  }
  new_argv[out] = NULL;

  execv("/bin/sh", new_argv);
  perror("Orca Prism launcher: execv /bin/sh");
  free(new_argv);
  return 1;
}
