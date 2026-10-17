#!/bin/sh
# Live Ollama view: which models are loaded, how big, on GPU or CPU, and until when.
B='\033[1m'; C='\033[36m'; G='\033[32m'; Y='\033[33m'; D='\033[2m'; R='\033[0m'
while :; do
  printf '\033[H\033[2J'
  printf "${B}${C}Ollama on this Mac${R}  ${D}%s${R}\n\n" "$(date '+%H:%M:%S')"
  v=$(curl -s --max-time 2 "$OLLAMA_URL/api/version" | jq -r '.version // empty')
  if [ -z "$v" ]; then printf "${Y}Ollama is not answering at %s${R}\n" "$OLLAMA_URL"; sleep 3; continue; fi
  printf "${D}version${R} %s\n\n" "$v"
  printf "${B}${C}LOADED NOW${R}\n"
  loaded=$(curl -s "$OLLAMA_URL/api/ps" | jq -r '.models[]? | "\(.name)\t\((.size/1e9*10|floor)/10) GB\t\((.size_vram/.size*100|floor))\t\(.context_length // "-")\t\(.expires_at[11:19])"')
  if [ -z "$loaded" ]; then printf "  ${D}(none: a model loads on its first request)${R}\n"; else
    echo "$loaded" | while IFS="$(printf '\t')" read -r name size gpu ctx until; do
      # Where the model's weights sit (not how busy the GPU is): all in GPU memory is the fast case.
      if [ "$gpu" -ge 100 ]; then where="${G}runs fully on GPU${R}"; else where="${Y}split: GPU ${gpu}% / CPU $((100 - gpu))% (slower)${R}"; fi
      printf "  ${G}%s${R}  %s in memory  %b  ${D}context %s · unloads %s${R}\n" "$name" "$size" "$where" "$ctx" "$until"
    done; fi
  printf "\n${B}${C}AVAILABLE${R}\n"
  curl -s "$OLLAMA_URL/api/tags" | jq -r '.models[]? | "  \(.name)\t\((.size/1e9*10|floor)/10) GB\t\(.details.parameter_size) \(.details.quantization_level)"' \
    | while IFS="$(printf '\t')" read -r name size params; do printf "${G}%s${R}  %s  ${D}%s${R}\n" "$name" "$size" "$params"; done
  sleep 2
done
