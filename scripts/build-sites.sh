#!/usr/bin/env bash
# 기본 사이트(_site)와 E2E 원고 fixture 사이트(_site-<이름>)를 Jekyll로 빌드한다.
#
#   bash scripts/build-sites.sh          기본 사이트와 모든 fixture(E2E를 돌릴 때)
#   bash scripts/build-sites.sh --site   기본 사이트만(원고를 고칠 때, 공개할 때)
#
# fixture 원고 = docs/ 사본 + tests/fixtures/sites/<이름>/의 파일. 공개 샘플을 바꾸거나 지워도 시험이 거짓 실패하지 않도록
#  - tests/fixtures/seed-projects.txt에 있는 fixture는 공개 프로젝트 대신 고정 프로젝트(editor-layout/projects/)를 쓰고,
#  - .fixture-remove가 있는 fixture는 공개 프로젝트를 비운다.
# 빌드에 쓴 원고는 _fixture-docs/<이름>/에 남긴다(기본 사이트는 default). 시험이 같은 원고에서 기대값을 읽는다.
# 입력을 먼저 모두 복사하고, 모든 빌드가 끝난 뒤에 결과를 바꾼다. 도중에 실패하면 이전 결과가 그대로 남는다.
set -euo pipefail
cd "$(dirname "$0")/.."

export BASEURL="${BASEURL:-/blueseo-resume}"
export RUBYOPT=-W0 # Jekyll 4.3이 쓰는 gem들의 Ruby 3.4 예고 경고가 사이트마다 되풀이되지 않게 한다. Jekyll의 오류는 그대로 보인다
FIXTURES=tests/fixtures/sites
names=(default)
case "$*" in
  '') for dir in "$FIXTURES"/*/; do names+=("$(basename "$dir")"); done ;;
  --site) ;;
  *) echo "사용법: bash scripts/build-sites.sh [--site]" >&2; exit 2 ;;
esac

seeded="$(tr -d '\r' < tests/fixtures/seed-projects.txt | sed '/^#/d; /^$/d')"
for name in $seeded; do
  [ -d "$FIXTURES/$name" ] || { echo "seed-projects.txt의 fixture가 없습니다: $name" >&2; exit 1; }
done

work="$(mktemp -d "$PWD/.build-sites.XXXXXX")"
export work
trap 'rm -rf "$work"' EXIT

for name in "${names[@]}"; do
  src="$work/docs/$name"
  mkdir -p "$src"
  tar -C docs --exclude='./[0-9][0-9][0-9]-*' --exclude='./.jekyll-cache' -cf - . | tar -C "$src" -xf -
  [ "$name" != default ] || continue
  seed=false
  if grep -qxF -- "$name" <<< "$seeded"; then seed=true; fi
  if [ "$seed" = true ] || [ -e "$FIXTURES/$name/.fixture-remove" ]; then rm -f "$src"/projects/*.md; fi
  if [ "$seed" = true ]; then cp "$FIXTURES"/editor-layout/projects/*.md "$src/projects/"; fi
  cp -R "$FIXTURES/$name/." "$src/"
done

build() {
  bundle exec jekyll build --quiet --source "$work/docs/$1" --destination "$work/site/$1" --baseurl "$BASEURL" || { echo "빌드 실패: $1" >&2; return 1; }
}
export -f build
bundle install --quiet
printf '%s\n' "${names[@]}" | xargs -P 4 -I{} bash -c 'build "$1"' _ {}

for name in "${names[@]}"; do
  site="_site-$name"
  if [ "$name" = default ]; then site=_site; fi
  rm -rf "$site" "_fixture-docs/$name"
  mkdir -p "_fixture-docs/$name"
  mv "$work/site/$name" "$site"
  mv "$work/docs/$name"/{_data,about.md,projects} "_fixture-docs/$name/"
done
echo "빌드 완료: 사이트 ${#names[@]}개"
