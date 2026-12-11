#!/bin/sh
# Stamps every script/style URL in index.html with the current commit so a
# deploy is never served from a stale cache. Run before every push.
SHA=$(git rev-parse --short HEAD)
sed -i -E "s#(src=\"js/[a-z0-9_-]+\.js)(\?v=[0-9a-f]+)?\"#\1?v=$SHA\"#g; s#(href=\"assets/[a-z0-9_-]+\.css)(\?v=[0-9a-f]+)?\"#\1?v=$SHA\"#g" index.html
echo "stamped $SHA"
