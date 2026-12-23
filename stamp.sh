#!/bin/sh
# Stamps every script/style URL in index.html with a fresh build id so a deploy
# is never served from a stale cache. Run before every push.
# Covers js/, assets/vendor/ and assets/*.css, and sets build.js's own ?v= and
# window.BUILD to the same value: license2.js compares the page's build number
# with the ?v= on the licence scripts, and a mismatch refuses every save. A
# partial stamp is what broke builds 111000 and 111500.
SHA=$(date +%Y%m%d%H%M%S)
sed -i -E "s#(src=\"js/[a-z0-9_-]+\.js)(\?v=[0-9a-zA-Z]+)?\"#\1?v=$SHA\"#g; s#(src=\"assets/vendor/[a-z0-9_.-]+\.js)(\?v=[0-9a-zA-Z]+)?\"#\1?v=$SHA\"#g; s#(href=\"assets/[a-z0-9_-]+\.css)(\?v=[0-9a-zA-Z]+)?\"#\1?v=$SHA\"#g; s#(src=\"build\.js)(\?v=[0-9a-zA-Z]+)?\"#\1?v=$SHA\"#g" index.html
sed -i "s/window.BUILD = '[0-9]\{14\}';/window.BUILD = '$SHA';/" build.js
# sw.js: نفس الـstamp جوّه الـworker. deploy.sh بيرفض ينشر لو الرقمين اختلفوا.
sed -i "s/^const STAMP = '[0-9]\{14\}';/const STAMP = '$SHA';/" sw.js
# manifest بيتحمّل بالـstamp كمان عشان المتصفح ما يقراهوش من كاش قديم
sed -i -E "s#(href=\"manifest\.json)(\?v=[0-9a-zA-Z]+)?\"#\1?v=$SHA\"#g" index.html
echo "stamped $SHA (sw.js + manifest)"
