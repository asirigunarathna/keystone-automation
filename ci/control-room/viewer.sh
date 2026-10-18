#!/bin/sh
# Two screens shaped like their panes so noVNC fills them: 1 = browser (2:1, slot 1), 2 = mobile
# (about square, the two-slot Mobile pane). Each: a virtual display, a window manager without
# decorations, a watcher that stretches every window to the screen, VNC on loopback, noVNC on 608N, a Playwright server on 300N.
mkdir -p "$HOME/.fluxbox"
printf '[app] (.*)\n  [Maximized] {yes}\n  [Deco] {NONE}\n[end]\n' > "$HOME/.fluxbox/apps"
printf 'session.screen0.toolbar.visible: false\n' > "$HOME/.fluxbox/init"
start() { n=$1; size=$2
  Xvfb ":$n" -screen 0 "${size}x24" -nolisten tcp &
  sleep 1
  DISPLAY=":$n" fluxbox >/dev/null 2>&1 &
  x11vnc -display ":$n" -forever -shared -nopw -quiet -localhost -rfbport "590$n" >/dev/null 2>&1 &
  websockify --web /usr/share/novnc "608$n" "localhost:590$n" >/dev/null 2>&1 &
  DISPLAY=":$n" playwright run-server --host 0.0.0.0 --port "300$n" &
  # Browsers size their own windows; every visible window is stretched to the whole screen.
  (while :; do
    DISPLAY=":$n" xdotool search --onlyvisible --class . 2>/dev/null | while read -r w; do
      DISPLAY=":$n" xdotool windowmove "$w" 0 0 windowsize "$w" "${size%x*}" "${size#*x}" 2>/dev/null
    done
    sleep 1
  done) &
}
start 1 1600x800
start 2 960x1000
wait
