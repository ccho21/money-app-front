#!/bin/bash
# 배포 전 검사: 시험, eslint, 빌드, 타입 검사. 하나라도 실패하면 1로 끝난다.
# 빌드는 임시 복사본에서 한다. 같은 폴더에서 하면 켜 둔 `npm run dev`의 .next를 덮어쓴다.
set -u
cd "$(dirname "$0")/../../.." || exit 1
project=$PWD
tmp=$(mktemp -d) || exit 1
copy=$tmp/copy
trap 'rm -rf "$tmp"' EXIT

run() { # 이름, 명령
  local name=$1
  shift
  if "$@" >"$tmp/$name.log" 2>&1; then
    echo "통과  $name" >"$tmp/$name.result"
  else
    { echo "실패  $name"; tail -40 "$tmp/$name.log"; } >"$tmp/$name.result"
    touch "$tmp/failed"
  fi
}

build() {
  mkdir "$copy" || return 1
  local f
  for f in $(ls -A); do
    case $f in
      .git | .next | .swc | .claude | .env.local | *.tsbuildinfo) ;;
      *) cp -cR "$f" "$copy/" || return 1 ;; # -c: 맥에서는 용량을 더 쓰지 않고 바로 복사된다
    esac
  done
  # 비밀 값은 복사하지 않고 연결만 한다.
  [ -f .env.local ] && ln -s "$project/.env.local" "$copy/.env.local"
  cd "$copy" && npm run build
}

run test npm test &
run eslint npx eslint src &
run build build &
wait
# 빌드가 만든 타입까지 함께 본다.
(cd "$copy" && run tsc npx tsc --noEmit)

cat "$tmp/test.result" "$tmp/eslint.result" "$tmp/build.result" "$tmp/tsc.result"
[ ! -e "$tmp/failed" ]
