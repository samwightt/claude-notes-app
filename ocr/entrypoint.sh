#!/bin/sh
# On arm64, paddle can fail with a libgomp static TLS error unless libgomp is preloaded.
if [ "$(uname -m)" = "aarch64" ] && [ -f "$LD_PRELOAD_AARCH64" ]; then
  export LD_PRELOAD="$LD_PRELOAD_AARCH64${LD_PRELOAD:+:$LD_PRELOAD}"
fi
exec "$@"
