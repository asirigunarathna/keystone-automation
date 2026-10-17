#!/bin/sh
# Live Ollama view: which models are loaded, how big, on GPU or CPU, and until when.
while :; do
  printf '\033[H\033[2J'
  printf '\033[1mOllama on this Mac\033[0m  %s\n\n' "$(date '+%H:%M:%S')"
  v=$(curl -s --max-time 2 "$OLLAMA_URL/api/version" | jq -r '.version // empty')
  if [ -z "$v" ]; then echo "Ollama is not answering at $OLLAMA_URL"; sleep 3; continue; fi
  echo "version $v"
  echo
  echo "LOADED NOW"
  curl -s "$OLLAMA_URL/api/ps" | jq -r '.models[]? | "  \(.name)  \((.size/1e9*10|floor)/10) GB  GPU \((.size_vram/.size*100|floor))%  until \(.expires_at[11:19])"' | grep . || echo "  (none: a model loads on its first request)"
  echo
  echo "AVAILABLE"
  curl -s "$OLLAMA_URL/api/tags" | jq -r '.models[]? | "  \(.name)  \((.size/1e9*10|floor)/10) GB  \(.details.parameter_size) \(.details.quantization_level)"'
  sleep 2
done
