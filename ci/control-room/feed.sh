#!/bin/sh
# Coloured live view of one control-room feed: timestamps dim, Claude orange, Qwen cyan, tools amber,
# PASS green, FAIL and errors red, section rules bold. Briefs (instructions.log) also colour their
# labels, code and stop conditions.
tail -n 400 -F "/logs/$1" 2>/dev/null | awk '
  BEGIN { D="\033[2m"; O="\033[38;5;215m"; C="\033[36m"; A="\033[33m"; G="\033[32m"; R="\033[31m"; M="\033[35m"; B="\033[1m"; Z="\033[0m" }
  { line = $0 }
  /════/ { print B O line Z; fflush(); next }
  /FAIL|ERROR|refused|failed|Stop and ask/ { print R line Z; fflush(); next }
  /PASS|merged|MERGED|published|✓/ { print G line Z; fflush(); next }
  /🔧/ { print A line Z; fflush(); next }
  /💭/ { print D line Z; fflush(); next }
  /💬|▶ task|session started/ { print C line Z; fflush(); next }
  /^#+ / { print B M line Z; fflush(); next }
  /^(worktree|model|briefing|skills|tools|prompt|allowed shell|outcome):/ {
    i = index(line, ":"); print C substr(line, 1, i) Z substr(line, i + 1); fflush(); next }
  /^[0-9][0-9]:[0-9][0-9]:[0-9][0-9]/ { line = D substr(line, 1, 8) Z substr(line, 9) }
  {
    gsub(/\*\*[^*]+\*\*/, A "&" Z, line)
    gsub(/`[^`]+`/, G "&" Z, line)
    sub(/^  *[0-9]+\./, D "&" Z, line)
    print line; fflush()
  }'
